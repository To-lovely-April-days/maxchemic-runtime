using System.Data.Common;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Logging;
using MySqlConnector;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 实验记录的库（架构 4.7）。配了 MySQL 就用 MySQL，用旧程序的四张表（experiment_records / experiment_node_records /
/// experiment_device_data / experiment_variables），缺的列补上（只加不改，旧程序照常能读）；另加报警和备注两张表。
/// 没配 MySQL 就用本机 SQLite 文件，表和列一样。两种库用同一套 SQL（参数、LIMIT/OFFSET 两边都认）。
/// 时间按 Runtime 这台电脑的本地时间存（和旧程序一样），读出来再按本机时区还原。
/// </summary>
public sealed class HistoryStore
{
    public enum Dialect { MySql, Sqlite }

    internal static readonly JsonSerializerOptions Json = new()
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly string _connectionString;
    private readonly ILogger _logger;
    private readonly SemaphoreSlim _schemaGate = new(1, 1);
    private volatile bool _schemaReady;

    public HistoryStore(HistoryOptions options, ILogger logger)
    {
        _logger = logger;
        if (!string.IsNullOrWhiteSpace(options.MySql))
        {
            Kind = Dialect.MySql;
            var b = new MySqlConnectionStringBuilder(options.MySql) { AllowUserVariables = true };
            if (b.ConnectionTimeout > 10) b.ConnectionTimeout = 5;   // 连不上时别让写库线程卡太久
            _connectionString = b.ConnectionString;
            Where = $"MySQL · {b.Server}/{b.Database}";
        }
        else
        {
            Kind = Dialect.Sqlite;
            var path = Path.IsPathRooted(options.LocalFile) ? options.LocalFile : Path.Combine(AppContext.BaseDirectory, options.LocalFile);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            _connectionString = new SqliteConnectionStringBuilder { DataSource = path, DefaultTimeout = 10 }.ToString();
            Where = "本机文件 · " + options.LocalFile;
            LocalPath = path;
        }
    }

    public Dialect Kind { get; }
    public string Where { get; }
    /// <summary>存在本机 SQLite 文件时的完整路径（存 MySQL 时是 null）。</summary>
    public string? LocalPath { get; }

    /// <summary>把本机 SQLite 库拷一份到 file（用 SQLite 自己的在线备份，写库照常，拷出来的是一致的）。只对本机文件有效。</summary>
    public async Task BackupLocalToAsync(string file, CancellationToken ct)
    {
        if (Kind != Dialect.Sqlite) throw new InvalidOperationException("运行记录存在 MySQL 里，用数据库自己的备份");
        await using var src = (SqliteConnection)await OpenAsync(ct).ConfigureAwait(false);
        await using var dst = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = file, Pooling = false }.ToString());
        await dst.OpenAsync(ct).ConfigureAwait(false);
        src.BackupDatabase(dst);
    }

    private async Task<DbConnection> OpenAsync(CancellationToken ct)
    {
        DbConnection c = Kind == Dialect.MySql ? new MySqlConnection(_connectionString) : new SqliteConnection(_connectionString);
        try
        {
            await c.OpenAsync(ct).ConfigureAwait(false);
            if (!_schemaReady) await EnsureSchemaAsync(c, ct).ConfigureAwait(false);
            return c;
        }
        catch
        {
            await c.DisposeAsync().ConfigureAwait(false);
            throw;
        }
    }

    // ================= 建表 =================

    private async Task EnsureSchemaAsync(DbConnection c, CancellationToken ct)
    {
        await _schemaGate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (_schemaReady) return;
            var my = Kind == Dialect.MySql;
            if (!my) await ExecAsync(c, null, "PRAGMA journal_mode=WAL;", ct).ConfigureAwait(false);
            foreach (var ddl in my ? MySqlTables : SqliteTables)
                await ExecAsync(c, null, ddl, ct).ConfigureAwait(false);

            // 旧程序建的表缺 Runtime 要用的列：补上（只加，不改旧列）
            foreach (var (table, column, myType, liteType) in ExtraColumns)
            {
                if (await HasColumnAsync(c, table, column, ct).ConfigureAwait(false)) continue;
                await ExecAsync(c, null, $"ALTER TABLE {table} ADD COLUMN {column} {(my ? myType : liteType)}", ct).ConfigureAwait(false);
                _logger.LogInformation("实验记录表 {Table} 加了列 {Column}", table, column);
            }
            if (!my)
                foreach (var idx in SqliteIndexes)
                    await ExecAsync(c, null, idx, ct).ConfigureAwait(false);
            _schemaReady = true;
        }
        finally
        {
            _schemaGate.Release();
        }
    }

    private async Task<bool> HasColumnAsync(DbConnection c, string table, string column, CancellationToken ct)
    {
        var sql = Kind == Dialect.MySql
            ? "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = @t AND COLUMN_NAME = @c"
            : "SELECT COUNT(*) FROM pragma_table_info(@t) WHERE name = @c";
        await using var cmd = Command(c, null, sql, ("@t", table), ("@c", column));
        return Convert.ToInt64(await cmd.ExecuteScalarAsync(ct).ConfigureAwait(false), CultureInfo.InvariantCulture) > 0;
    }

    // 旧程序的四张表（Maxchemical.sql），加 IF NOT EXISTS；新库的时间带毫秒
    private static readonly string[] MySqlTables =
    {
        """
        CREATE TABLE IF NOT EXISTS experiment_records (
            id INT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL UNIQUE,
            experiment_name VARCHAR(200) NOT NULL,
            flow_name VARCHAR(200) NOT NULL,
            start_time DATETIME(3) NOT NULL,
            end_time DATETIME(3) NULL,
            duration_seconds DOUBLE NULL,
            is_successful BOOLEAN NOT NULL DEFAULT FALSE,
            total_nodes INT NOT NULL DEFAULT 0,
            completed_nodes INT NOT NULL DEFAULT 0,
            error_message TEXT NULL,
            simulation_mode BOOLEAN NOT NULL DEFAULT FALSE,
            operator_name VARCHAR(100) NULL,
            description TEXT NULL,
            tags VARCHAR(500) NULL,
            created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_start_time (start_time),
            INDEX idx_experiment_name (experiment_name),
            INDEX idx_is_successful (is_successful),
            INDEX idx_simulation_mode (simulation_mode)
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_node_records (
            id INT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            node_id VARCHAR(50) NOT NULL,
            node_name VARCHAR(200) NOT NULL,
            node_type VARCHAR(50) NOT NULL,
            device_id VARCHAR(50) NULL,
            device_name VARCHAR(200) NULL,
            command_name VARCHAR(100) NULL,
            start_time DATETIME(3) NOT NULL,
            end_time DATETIME(3) NULL,
            duration_ms DOUBLE NULL,
            is_successful BOOLEAN NOT NULL DEFAULT FALSE,
            error_message TEXT NULL,
            input_parameters TEXT NULL,
            output_parameters TEXT NULL,
            execution_order INT NOT NULL DEFAULT 0,
            created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_experiment_id (experiment_id),
            INDEX idx_device_id (device_id),
            INDEX idx_start_time (start_time),
            FOREIGN KEY (experiment_id) REFERENCES experiment_records(experiment_id) ON DELETE CASCADE
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_device_data (
            id INT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            device_id VARCHAR(50) NOT NULL,
            device_name VARCHAR(200) NOT NULL,
            parameter_name VARCHAR(100) NOT NULL,
            parameter_value TEXT NOT NULL,
            parameter_type VARCHAR(50) NOT NULL,
            unit VARCHAR(20) NULL,
            timestamp DATETIME(3) NOT NULL,
            command_name VARCHAR(100) NULL,
            node_id VARCHAR(50) NULL,
            node_name VARCHAR(200) NULL,
            data_direction ENUM('INPUT', 'OUTPUT') NOT NULL DEFAULT 'OUTPUT',
            created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_experiment_id (experiment_id),
            INDEX idx_device_id (device_id),
            INDEX idx_timestamp (timestamp),
            INDEX idx_export_query (experiment_id, device_id, parameter_name, data_direction, timestamp),
            FOREIGN KEY (experiment_id) REFERENCES experiment_records(experiment_id) ON DELETE CASCADE
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_variables (
            id INT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            variable_name VARCHAR(100) NOT NULL,
            variable_value TEXT NOT NULL,
            variable_type VARCHAR(50) NOT NULL,
            source_node_id VARCHAR(50) NULL,
            source_device_id VARCHAR(50) NULL,
            timestamp DATETIME(3) NOT NULL,
            created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_experiment_id (experiment_id),
            INDEX idx_variable_name (variable_name),
            INDEX idx_timestamp (timestamp),
            FOREIGN KEY (experiment_id) REFERENCES experiment_records(experiment_id) ON DELETE CASCADE
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_alarms (
            id INT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            alarm_id VARCHAR(50) NOT NULL,
            title VARCHAR(200) NOT NULL,
            priority VARCHAR(20) NOT NULL,
            source VARCHAR(20) NOT NULL,
            device_name VARCHAR(200) NULL,
            tag_name VARCHAR(200) NULL,
            value DOUBLE NULL,
            limit_value DOUBLE NULL,
            unit VARCHAR(20) NULL,
            raised_at DATETIME(3) NOT NULL,
            returned_at DATETIME(3) NULL,
            acked_at DATETIME(3) NULL,
            acked_by VARCHAR(100) NULL,
            context TEXT NULL,
            UNIQUE KEY uq_experiment_alarm (experiment_id, alarm_id)
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_notes (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            note TEXT NOT NULL,
            author VARCHAR(100) NOT NULL,
            created_at DATETIME(3) NOT NULL,
            INDEX idx_experiment_id (experiment_id)
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_results (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            name VARCHAR(100) NOT NULL,
            value DOUBLE NOT NULL,
            unit VARCHAR(20) NULL,
            source VARCHAR(300) NULL,
            filled_by VARCHAR(100) NOT NULL,
            filled_at DATETIME(3) NOT NULL,
            UNIQUE KEY uq_experiment_result (experiment_id, name)
        ) DEFAULT CHARSET=utf8mb4
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_signatures (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            experiment_id VARCHAR(50) NOT NULL,
            meaning VARCHAR(20) NOT NULL,
            user_id VARCHAR(50) NOT NULL,
            user_name VARCHAR(100) NOT NULL,
            signed_at DATETIME(3) NOT NULL,
            UNIQUE KEY uq_experiment_signature (experiment_id, meaning)
        ) DEFAULT CHARSET=utf8mb4
        """,
    };

    private static readonly string[] SqliteTables =
    {
        """
        CREATE TABLE IF NOT EXISTS experiment_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL UNIQUE,
            experiment_name TEXT NOT NULL,
            flow_name TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NULL,
            duration_seconds REAL NULL,
            is_successful INTEGER NOT NULL DEFAULT 0,
            total_nodes INTEGER NOT NULL DEFAULT 0,
            completed_nodes INTEGER NOT NULL DEFAULT 0,
            error_message TEXT NULL,
            simulation_mode INTEGER NOT NULL DEFAULT 0,
            operator_name TEXT NULL,
            description TEXT NULL,
            tags TEXT NULL,
            created_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_node_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            node_id TEXT NOT NULL,
            node_name TEXT NOT NULL,
            node_type TEXT NOT NULL,
            device_id TEXT NULL,
            device_name TEXT NULL,
            command_name TEXT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NULL,
            duration_ms REAL NULL,
            is_successful INTEGER NOT NULL DEFAULT 0,
            error_message TEXT NULL,
            input_parameters TEXT NULL,
            output_parameters TEXT NULL,
            execution_order INTEGER NOT NULL DEFAULT 0,
            created_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_device_data (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            device_id TEXT NOT NULL,
            device_name TEXT NOT NULL,
            parameter_name TEXT NOT NULL,
            parameter_value TEXT NOT NULL,
            parameter_type TEXT NOT NULL,
            unit TEXT NULL,
            timestamp TEXT NOT NULL,
            command_name TEXT NULL,
            node_id TEXT NULL,
            node_name TEXT NULL,
            data_direction TEXT NOT NULL DEFAULT 'OUTPUT',
            created_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_variables (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            variable_name TEXT NOT NULL,
            variable_value TEXT NOT NULL,
            variable_type TEXT NOT NULL,
            source_node_id TEXT NULL,
            source_device_id TEXT NULL,
            timestamp TEXT NOT NULL,
            created_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_alarms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            alarm_id TEXT NOT NULL,
            title TEXT NOT NULL,
            priority TEXT NOT NULL,
            source TEXT NOT NULL,
            device_name TEXT NULL,
            tag_name TEXT NULL,
            value REAL NULL,
            limit_value REAL NULL,
            unit TEXT NULL,
            raised_at TEXT NOT NULL,
            returned_at TEXT NULL,
            acked_at TEXT NULL,
            acked_by TEXT NULL,
            context TEXT NULL,
            UNIQUE (experiment_id, alarm_id)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            note TEXT NOT NULL,
            author TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            name TEXT NOT NULL COLLATE NOCASE,
            value REAL NOT NULL,
            unit TEXT NULL,
            source TEXT NULL,
            filled_by TEXT NOT NULL,
            filled_at TEXT NOT NULL,
            UNIQUE (experiment_id, name)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS experiment_signatures (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            meaning TEXT NOT NULL,
            user_id TEXT NOT NULL,
            user_name TEXT NOT NULL,
            signed_at TEXT NOT NULL,
            UNIQUE (experiment_id, meaning)
        )
        """,
    };

    private static readonly string[] SqliteIndexes =
    {
        "CREATE INDEX IF NOT EXISTS idx_er_start ON experiment_records(start_time)",
        "CREATE INDEX IF NOT EXISTS idx_enr_exp ON experiment_node_records(experiment_id, execution_order)",
        "CREATE INDEX IF NOT EXISTS idx_edd_exp ON experiment_device_data(experiment_id, device_id, parameter_name, timestamp)",
        "CREATE INDEX IF NOT EXISTS idx_ev_exp ON experiment_variables(experiment_id)",
        "CREATE INDEX IF NOT EXISTS idx_ea_exp ON experiment_alarms(experiment_id)",
        "CREATE INDEX IF NOT EXISTS idx_en_exp ON experiment_notes(experiment_id)",
    };

    // Runtime 比旧程序多记的列（旧程序的表上补，旧列一个不动）
    private static readonly (string Table, string Column, string MySql, string Sqlite)[] ExtraColumns =
    {
        ("experiment_records", "run_state", "VARCHAR(20) NULL", "TEXT NULL"),
        ("experiment_records", "project_id", "VARCHAR(100) NULL", "TEXT NULL"),
        ("experiment_records", "project_name", "VARCHAR(200) NULL", "TEXT NULL"),
        ("experiment_records", "flow_version", "VARCHAR(100) NULL", "TEXT NULL"),
        ("experiment_records", "parameter_overrides", "TEXT NULL", "TEXT NULL"),
        ("experiment_records", "terminal", "VARCHAR(100) NULL", "TEXT NULL"),
        ("experiment_records", "result_message", "TEXT NULL", "TEXT NULL"),
        ("experiment_records", "recovered", "BOOLEAN NULL", "INTEGER NULL"),
        ("experiment_records", "devices", "TEXT NULL", "TEXT NULL"),
        ("experiment_records", "pauses", "TEXT NULL", "TEXT NULL"),
        ("experiment_records", "limits", "TEXT NULL", "TEXT NULL"),
        ("experiment_records", "readings_cleared_at", "DATETIME(3) NULL", "TEXT NULL"),
        ("experiment_node_records", "node_status", "VARCHAR(20) NULL", "TEXT NULL"),
        ("experiment_node_records", "node_path", "VARCHAR(500) NULL", "TEXT NULL"),
        ("experiment_node_records", "attempt", "INT NULL", "INTEGER NULL"),
        ("experiment_device_data", "display_name", "VARCHAR(200) NULL", "TEXT NULL"),
    };

    /// <summary>能不能连上（建表也会顺便做）。</summary>
    public async Task PingAsync(CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await ExecAsync(c, null, "SELECT 1", ct).ConfigureAwait(false);
    }

    // ================= 写 =================

    /// <summary>一批写进去（一个事务）：要么全写进去，要么全没写（调用方把整批记到本机文件，下次再补）。</summary>
    public async Task WriteAsync(IReadOnlyList<HistoryItem> batch, CancellationToken ct)
    {
        if (batch.Count == 0) return;
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using var tx = await c.BeginTransactionAsync(ct).ConfigureAwait(false);
        foreach (var item in batch)
        {
            switch (item)
            {
                case RunItem r: await UpsertRunAsync(c, tx, r.Run, ct).ConfigureAwait(false); break;
                case NodeItem n: await InsertNodeAsync(c, tx, n.Node, ct).ConfigureAwait(false); break;
                case SampleItem s: await InsertSampleAsync(c, tx, s, ct).ConfigureAwait(false); break;
                case VariableItem v: await InsertVariableAsync(c, tx, v, ct).ConfigureAwait(false); break;
                case AlarmItem a: await UpsertAlarmAsync(c, tx, a, ct).ConfigureAwait(false); break;
                case DevicesItem d: await SetDevicesAsync(c, tx, d.RunId, d.Devices, ct).ConfigureAwait(false); break;
            }
        }
        await tx.CommitAsync(ct).ConfigureAwait(false);
    }

    private async Task UpsertRunAsync(DbConnection c, DbTransaction tx, ExperimentDto r, CancellationToken ct)
    {
        var values = new (string, object?)[]
        {
            ("@id", r.RunId), ("@name", Cut(r.FlowName, 200)), ("@flow", Cut(r.FlowName, 200)), ("@start", T(r.StartedAt)), ("@end", T(r.EndedAt)),
            ("@dur", r.DurationSeconds), ("@ok", r.State == nameof(FlowRunState.Completed)), ("@total", r.TotalNodes), ("@done", r.CompletedNodes),
            ("@err", r.Error), ("@sim", r.Simulation), ("@op", Cut(r.StartedBy, 100)), ("@state", Cut(r.State, 20)), ("@pid", Cut(r.ProjectId, 100)),
            ("@pname", Cut(r.ProjectName, 200)), ("@ver", Cut(r.FlowVersion, 100)), ("@over", r.ParameterOverrides.Count == 0 ? null : JsonSerializer.Serialize(r.ParameterOverrides, Json)),
            ("@term", Cut(r.Terminal, 100)), ("@msg", r.Message), ("@rec", r.Recovered),
            ("@pauses", r.Pauses is { Count: > 0 } ps ? JsonSerializer.Serialize(ps, Json) : null),
            ("@limits", r.Limits is { Count: > 0 } ls ? JsonSerializer.Serialize(ls, Json) : null),
        };
        const string set = "experiment_name=@name, flow_name=@flow, start_time=@start, end_time=@end, duration_seconds=@dur, is_successful=@ok, " +
                           "total_nodes=@total, completed_nodes=@done, error_message=@err, simulation_mode=@sim, operator_name=COALESCE(@op, operator_name), " +
                           "run_state=@state, project_id=@pid, project_name=@pname, flow_version=@ver, parameter_overrides=@over, " +
                           "terminal=COALESCE(@term, terminal), result_message=@msg, recovered=@rec, pauses=COALESCE(@pauses, pauses), limits=COALESCE(@limits, limits)";
        await using (var up = Command(c, tx, $"UPDATE experiment_records SET {set} WHERE experiment_id=@id", values))
            if (await up.ExecuteNonQueryAsync(ct).ConfigureAwait(false) > 0) return;
        await using var ins = Command(c, tx,
            "INSERT INTO experiment_records (experiment_id, experiment_name, flow_name, start_time, end_time, duration_seconds, is_successful, total_nodes, completed_nodes, " +
            "error_message, simulation_mode, operator_name, run_state, project_id, project_name, flow_version, parameter_overrides, terminal, result_message, recovered, pauses, limits) " +
            "VALUES (@id, @name, @flow, @start, @end, @dur, @ok, @total, @done, @err, @sim, @op, @state, @pid, @pname, @ver, @over, @term, @msg, @rec, @pauses, @limits)", values);
        await ins.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    /// <summary>这次运行用到的设备（ID → 名字），开始时写一次。</summary>
    private async Task SetDevicesAsync(DbConnection c, DbTransaction tx, string runId, IReadOnlyList<ExperimentDeviceDto> devices, CancellationToken ct)
    {
        await using var cmd = Command(c, tx, "UPDATE experiment_records SET devices=@d WHERE experiment_id=@id",
            ("@d", JsonSerializer.Serialize(devices, Json)), ("@id", runId));
        await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    private async Task InsertNodeAsync(DbConnection c, DbTransaction tx, NodeRecordDto n, CancellationToken ct)
    {
        await using var cmd = Command(c, tx,
            "INSERT INTO experiment_node_records (experiment_id, node_id, node_name, node_type, device_id, device_name, command_name, start_time, end_time, duration_ms, " +
            "is_successful, error_message, input_parameters, output_parameters, execution_order, node_status, node_path, attempt) " +
            "VALUES (@id, @nid, @name, @type, @dev, @dname, @cmd, @start, @end, @dur, @ok, @err, @in, @out, @seq, @status, @path, @attempt)",
            ("@id", n.RunId), ("@nid", Cut(n.NodeId, 50)), ("@name", Cut(n.DisplayName, 200)), ("@type", Cut(n.NodeType, 50)), ("@dev", Cut(n.DeviceId, 50)),
            ("@dname", Cut(n.DeviceName, 200)), ("@cmd", Cut(n.CommandName, 100)), ("@start", T(n.StartedAt)), ("@end", T(n.EndedAt)), ("@dur", n.DurationMs),
            ("@ok", n.Status == NodeRunStatus.Succeeded), ("@err", n.Error),
            ("@in", n.Inputs is { Count: > 0 } ? JsonSerializer.Serialize(n.Inputs, Json) : null),
            ("@out", n.Outputs is { Count: > 0 } ? JsonSerializer.Serialize(n.Outputs, Json) : null),
            ("@seq", n.Seq), ("@status", Cut(n.Status.ToString(), 20)), ("@path", Cut(n.Path, 500)), ("@attempt", n.Attempt));
        await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    private async Task InsertSampleAsync(DbConnection c, DbTransaction tx, SampleItem s, CancellationToken ct)
    {
        await using var cmd = Command(c, tx,
            "INSERT INTO experiment_device_data (experiment_id, device_id, device_name, parameter_name, parameter_value, parameter_type, unit, timestamp, node_name, data_direction, display_name) " +
            "VALUES (@id, @dev, @dname, @p, @v, 'Double', @u, @t, @node, 'OUTPUT', @disp)",
            ("@id", s.RunId), ("@dev", Cut(s.DeviceId, 50)), ("@dname", Cut(s.DeviceName ?? s.DeviceId, 200)), ("@p", Cut(s.Name, 100)),
            ("@v", s.Value.ToString("R", CultureInfo.InvariantCulture)), ("@u", Cut(s.Unit, 20)), ("@t", T(s.At)), ("@node", AutoCollect), ("@disp", Cut(s.DisplayName, 200)));
        await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    /// <summary>运行期间自动采集的读数，node_name 都写这个（和旧程序一样，和命令里读回来的数分开）。</summary>
    public const string AutoCollect = "自动采集";

    private async Task InsertVariableAsync(DbConnection c, DbTransaction tx, VariableItem v, CancellationToken ct)
    {
        await using var cmd = Command(c, tx,
            "INSERT INTO experiment_variables (experiment_id, variable_name, variable_value, variable_type, source_node_id, timestamp) VALUES (@id, @n, @v, @t, @node, @at)",
            ("@id", v.RunId), ("@n", Cut(v.Variable.Name, 100)), ("@v", v.Variable.Value ?? ""), ("@t", Cut(v.Variable.Type, 50)), ("@node", Cut(v.Variable.NodeId, 50)), ("@at", T(v.Variable.At)));
        await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    private async Task UpsertAlarmAsync(DbConnection c, DbTransaction tx, AlarmItem item, CancellationToken ct)
    {
        var a = item.Alarm;
        await using (var del = Command(c, tx, "DELETE FROM experiment_alarms WHERE experiment_id=@id AND alarm_id=@aid", ("@id", item.RunId), ("@aid", a.AlarmId)))
            await del.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
        await using var ins = Command(c, tx,
            "INSERT INTO experiment_alarms (experiment_id, alarm_id, title, priority, source, device_name, tag_name, value, limit_value, unit, raised_at, returned_at, acked_at, acked_by, context) " +
            "VALUES (@id, @aid, @title, @pri, @src, @dev, @tag, @v, @lim, @u, @raised, @ret, @ack, @by, @ctx)",
            ("@id", item.RunId), ("@aid", Cut(a.AlarmId, 50)), ("@title", Cut(a.Title, 200)), ("@pri", a.Priority.ToString()), ("@src", a.Source.ToString()),
            ("@dev", Cut(a.DeviceName, 200)), ("@tag", Cut(a.Tag, 200)), ("@v", Finite(a.Value)), ("@lim", Finite(a.Limit)), ("@u", Cut(a.Unit, 20)),
            ("@raised", T(a.RaisedAt)), ("@ret", T(a.ReturnedAt)), ("@ack", T(a.AckedAt)), ("@by", Cut(a.AckedBy, 100)), ("@ctx", a.Context));
        await ins.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    // 按保留设置能删原始读数的运行：结束在 @b 以前、还没删过、没签名
    private const string OldRuns = "SELECT r.experiment_id FROM experiment_records r WHERE r.end_time IS NOT NULL AND r.end_time < @b AND r.readings_cleared_at IS NULL " +
                                   "AND NOT EXISTS (SELECT 1 FROM experiment_signatures s WHERE s.experiment_id = r.experiment_id) " +
                                   "AND EXISTS (SELECT 1 FROM experiment_device_data d0 WHERE d0.experiment_id = r.experiment_id)";

    /// <summary>按这个时间删的话会删几次运行、多少笔读数（给设置页先看一眼）。</summary>
    public async Task<(int Runs, long Points)> OldReadingsAsync(DateTimeOffset before, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using var cmd = Command(c, null,
            $"SELECT COUNT(DISTINCT d.experiment_id), COUNT(*) FROM experiment_device_data d WHERE d.experiment_id IN ({OldRuns})", ("@b", T(before)));
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        if (!await r.ReadAsync(ct).ConfigureAwait(false)) return (0, 0);
        return (Convert.ToInt32(r.GetValue(0), CultureInfo.InvariantCulture), Convert.ToInt64(r.GetValue(1), CultureInfo.InvariantCulture));
    }

    /// <summary>
    /// 删掉 before 以前结束的运行的原始读数（一次运行一个事务；步骤、结果、报警、签名都不动；签了名的不删），记下是什么时候删的。
    /// 返回删了几次运行（有读数的）。
    /// </summary>
    /// <param name="cleared">每删完一批（最多 100 次运行）调一次，给它这一批的运行编号（记审计用；中途出错前删了的也记得到）。</param>
    public async Task<int> ClearOldReadingsAsync(DateTimeOffset before, DateTimeOffset at, CancellationToken ct, Action<IReadOnlyList<string>>? cleared = null)
    {
        var runs = 0;
        // 签了名的不删：每一小块删之前都在同一条语句里再看一遍（删着的时候有人签了名，就停在那）
        const string unsigned = "NOT EXISTS (SELECT 1 FROM experiment_signatures s WHERE s.experiment_id=@id)";
        var chunk = Kind == Dialect.MySql
            ? $"DELETE FROM experiment_device_data WHERE experiment_id=@id AND {unsigned} LIMIT 5000"
            : $"DELETE FROM experiment_device_data WHERE id IN (SELECT id FROM experiment_device_data WHERE experiment_id=@id LIMIT 5000) AND {unsigned}";
        while (true)
        {
            var ids = new List<string>();
            await using (var c = await OpenAsync(ct).ConfigureAwait(false))
            await using (var cmd = Command(c, null, OldRuns + " ORDER BY r.end_time LIMIT 100", ("@b", T(before))))
            await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
                while (await r.ReadAsync(ct).ConfigureAwait(false)) ids.Add(r.GetString(0));
            if (ids.Count == 0) return runs;
            var done = new List<string>();
            try
            {
                foreach (var id in ids)
                {
                    // 一块一块删（每块 5000 笔、自己提交），中间让一让：正在跑的实验照常写库
                    while (true)
                    {
                        int n;
                        await using (var c = await OpenAsync(ct).ConfigureAwait(false))
                        await using (var del = Command(c, null, chunk, ("@id", id)))
                            n = await del.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
                        if (n == 0) break;
                        await Task.Delay(20, ct).ConfigureAwait(false);
                    }
                    await using (var c = await OpenAsync(ct).ConfigureAwait(false))
                    await using (var up = Command(c, null, $"UPDATE experiment_records SET readings_cleared_at=@t WHERE experiment_id=@id AND {unsigned} " +
                                     "AND NOT EXISTS (SELECT 1 FROM experiment_device_data d WHERE d.experiment_id=@id)", ("@t", T(at)), ("@id", id)))
                        if (await up.ExecuteNonQueryAsync(ct).ConfigureAwait(false) > 0) { runs++; done.Add(id); }
                }
            }
            finally
            {
                if (done.Count > 0) cleared?.Invoke(done);
            }
            // 这一批一个都没删成（都被签了名）：别的批也不会变，停
            if (done.Count == 0) return runs;
        }
    }

    /// <summary>报告已经签了名，结果不能再改。</summary>
    public sealed class SignedException : Exception
    {
        public SignedException() : base("报告已经签了名，结果不能再改（要补充就写备注）") { }
    }

    /// <summary>报告签名：同一次运行每种意思只能签一次（表上有唯一约束；签过了返回 false）。</summary>
    public async Task<bool> SignAsync(string runId, SignatureMeaning meaning, string userId, string name, DateTimeOffset at, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using var cmd = Command(c, null,
            (Kind == Dialect.MySql ? "INSERT IGNORE" : "INSERT OR IGNORE") + " INTO experiment_signatures (experiment_id, meaning, user_id, user_name, signed_at) VALUES (@id, @m, @u, @n, @t)",
            ("@id", runId), ("@m", meaning.ToString()), ("@u", Cut(userId, 50)), ("@n", Cut(name, 100)), ("@t", T(at)));
        return await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false) > 0;
    }

    public async Task<IReadOnlyList<ExperimentSignatureDto>> SignaturesOfAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        var list = new List<ExperimentSignatureDto>();
        await using var cmd = Command(c, null, "SELECT meaning, user_id, user_name, signed_at FROM experiment_signatures WHERE experiment_id=@id ORDER BY signed_at, id", ("@id", runId));
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
            if (Enum.TryParse<SignatureMeaning>(r.GetString(0), out var m))
                list.Add(new ExperimentSignatureDto(m, r.GetString(1), r.GetString(2), ReadTime(r, 3)!.Value));
        return list;
    }

    public async Task<ExperimentNoteDto> AddNoteAsync(string runId, string text, string author, DateTimeOffset at, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using (var cmd = Command(c, null, "INSERT INTO experiment_notes (experiment_id, note, author, created_at) VALUES (@id, @n, @a, @t)",
                         ("@id", runId), ("@n", text), ("@a", Cut(author, 100)), ("@t", T(at))))
            await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
        await using var last = Command(c, null, Kind == Dialect.MySql ? "SELECT LAST_INSERT_ID()" : "SELECT last_insert_rowid()");
        var id = Convert.ToInt64(await last.ExecuteScalarAsync(ct).ConfigureAwait(false), CultureInfo.InvariantCulture);
        return new ExperimentNoteDto(id, runId, text, author, at);
    }

    /// <summary>
    /// 填结果（一个事务）。replaceAll：整组换掉（历史实验里填）；false：只换这几项、别的留着（DOE 填结果时带过来）。
    /// </summary>
    public async Task SetResultsAsync(string runId, IReadOnlyList<ExperimentResultInput> results, string by, DateTimeOffset at, bool replaceAll, CancellationToken ct)
    {
        // 名字不分大小写（MySQL 的 _ci 本来就不分；SQLite 列上是 NOCASE）；同一个名字只认第一个
        var rows = results.Where(r => !string.IsNullOrWhiteSpace(r.Name)).Select(r => r with { Name = Cut(r.Name.Trim(), 100)! })
            .GroupBy(r => r.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).ToList();
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using var tx = await c.BeginTransactionAsync(ct).ConfigureAwait(false);
        // 报告签了名就不能再改（在同一个事务里再看一遍，签名和改结果几乎同时也不会漏）
        await using (var signed = Command(c, tx, "SELECT COUNT(*) FROM experiment_signatures WHERE experiment_id=@id", ("@id", runId)))
            if (Convert.ToInt64(await signed.ExecuteScalarAsync(ct).ConfigureAwait(false), CultureInfo.InvariantCulture) > 0)
                throw new SignedException();
        var old = (await ResultsAsync(c, new[] { runId }, ct, tx).ConfigureAwait(false)).GetValueOrDefault(runId) ?? new List<ExperimentResultDto>();
        if (replaceAll)
            foreach (var o in old.Where(o => rows.All(r => !string.Equals(r.Name, o.Name, StringComparison.OrdinalIgnoreCase))))
            {
                await using var del = Command(c, tx, "DELETE FROM experiment_results WHERE experiment_id=@id AND name=@n", ("@id", runId), ("@n", o.Name));
                await del.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
            }
        foreach (var r in rows)
        {
            var was = old.FirstOrDefault(o => string.Equals(o.Name, r.Name, StringComparison.OrdinalIgnoreCase));
            if (r.Value is not { } v)
            {
                // 没有数：去掉这一项
                if (was == null) continue;
                await using var del = Command(c, tx, "DELETE FROM experiment_results WHERE experiment_id=@id AND name=@n", ("@id", runId), ("@n", was.Name));
                await del.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
                continue;
            }
            var unit = Cut(r.Unit, 20);
            var source = Cut(r.Source, 300);
            // 没改的那一项：谁、什么时候填的照旧
            if (was != null && was.Value.Equals(v) && was.Unit == unit && was.Source == source && was.Name == r.Name) continue;
            // 先改，没有再加（不先删：MySQL 上删一行没有的会锁一段，两边同时存容易死锁）
            int n;
            await using (var up = Command(c, tx, "UPDATE experiment_results SET name=@n, value=@v, unit=@u, source=@s, filled_by=@b, filled_at=@t WHERE experiment_id=@id AND name=@old",
                             ("@id", runId), ("@old", was?.Name ?? r.Name), ("@n", r.Name), ("@v", v), ("@u", unit), ("@s", source), ("@b", Cut(by, 100)), ("@t", T(at))))
                n = await up.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
            if (n > 0) continue;
            await using var ins = Command(c, tx, "INSERT INTO experiment_results (experiment_id, name, value, unit, source, filled_by, filled_at) VALUES (@id, @n, @v, @u, @s, @b, @t)",
                ("@id", runId), ("@n", r.Name), ("@v", v), ("@u", unit), ("@s", source), ("@b", Cut(by, 100)), ("@t", T(at)));
            await ins.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
        }
        await tx.CommitAsync(ct).ConfigureAwait(false);
    }

    /// <summary>一次运行的结果（运行记录还没写进库时也能读：结果是直接写的）。</summary>
    public async Task<IReadOnlyList<ExperimentResultDto>> ResultsOfAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        return (await ResultsAsync(c, new[] { runId }, ct).ConfigureAwait(false)).GetValueOrDefault(runId) ?? new List<ExperimentResultDto>();
    }

    /// <summary>这个流程以前填过的结果名（最多 20 个，常用的在前）。</summary>
    public async Task<IReadOnlyList<ResultNameDto>> ResultNamesAsync(string? flowName, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        var list = new List<ResultNameDto>();
        var sql = "SELECT r.name, MAX(r.unit), COUNT(*) FROM experiment_results r" +
                  (string.IsNullOrWhiteSpace(flowName) ? "" : " JOIN experiment_records e ON e.experiment_id = r.experiment_id WHERE e.flow_name = @f") +
                  " GROUP BY r.name ORDER BY COUNT(*) DESC, r.name LIMIT 20";
        await using var cmd = Command(c, null, sql, ("@f", flowName));
        await using var rd = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await rd.ReadAsync(ct).ConfigureAwait(false))
            list.Add(new ResultNameDto(rd.GetString(0), Str(rd, 1), Convert.ToInt32(rd.GetValue(2), CultureInfo.InvariantCulture)));
        return list;
    }

    private static async Task<Dictionary<string, List<ExperimentResultDto>>> ResultsAsync(DbConnection c, IReadOnlyCollection<string> runIds, CancellationToken ct, DbTransaction? tx = null)
    {
        var map = new Dictionary<string, List<ExperimentResultDto>>(StringComparer.Ordinal);
        if (runIds.Count == 0) return map;
        var names = runIds.Select((_, i) => "@r" + i).ToList();
        await using var cmd = Command(c, tx, $"SELECT experiment_id, name, value, unit, source, filled_by, filled_at FROM experiment_results WHERE experiment_id IN ({string.Join(",", names)}) ORDER BY id",
            runIds.Select((id, i) => ("@r" + i, (object?)id)).ToArray());
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
        {
            var id = r.GetString(0);
            if (!map.TryGetValue(id, out var list)) map[id] = list = new();
            list.Add(new ExperimentResultDto(r.GetString(1), Convert.ToDouble(r.GetValue(2), CultureInfo.InvariantCulture), Str(r, 3), Str(r, 4), r.GetString(5), ReadTime(r, 6)!.Value));
        }
        return map;
    }

    // ================= 查 =================

    public sealed record Query(DateTimeOffset? From = null, DateTimeOffset? To = null, string? Flow = null, string? State = null, string? Who = null, string? Q = null, string? ProjectId = null);

    private const string RunColumns =
        "experiment_id, flow_name, project_id, project_name, flow_version, run_state, simulation_mode, start_time, end_time, duration_seconds, " +
        "total_nodes, completed_nodes, result_message, error_message, operator_name, terminal, parameter_overrides, recovered, is_successful";

    public async Task<ExperimentPageDto> ListAsync(Query q, int offset, int limit, CancellationToken ct)
    {
        offset = Math.Max(0, offset);
        limit = Math.Clamp(limit, 1, 2000);
        var where = new List<string>();
        var args = new List<(string, object?)>();
        if (q.From is { } from) { where.Add("start_time >= @from"); args.Add(("@from", T(from))); }
        if (q.To is { } to) { where.Add("start_time < @to"); args.Add(("@to", T(to))); }
        if (!string.IsNullOrWhiteSpace(q.Flow)) { where.Add("flow_name = @flow"); args.Add(("@flow", q.Flow)); }
        if (!string.IsNullOrWhiteSpace(q.Who)) { where.Add("operator_name = @who"); args.Add(("@who", q.Who)); }
        if (!string.IsNullOrWhiteSpace(q.ProjectId)) { where.Add("project_id = @pid"); args.Add(("@pid", q.ProjectId)); }
        if (!string.IsNullOrWhiteSpace(q.State))
        {
            // 旧程序写的没有 run_state：按 is_successful / error_message / end_time 认（和 ReadRun 显示的一样）
            where.Add(q.State switch
            {
                nameof(FlowRunState.Completed) => "(run_state = @state OR (run_state IS NULL AND end_time IS NOT NULL AND is_successful = 1))",
                nameof(FlowRunState.Error) => "(run_state = @state OR (run_state IS NULL AND end_time IS NOT NULL AND is_successful = 0 AND error_message IS NOT NULL))",
                nameof(FlowRunState.Stopped) => "(run_state = @state OR (run_state IS NULL AND end_time IS NOT NULL AND is_successful = 0 AND error_message IS NULL))",
                _ => "run_state = @state",
            });
            args.Add(("@state", q.State));
        }
        if (!string.IsNullOrWhiteSpace(q.Q))
        {
            // % 和 _ 按字面找（两种库都认 ESCAPE）
            where.Add("(flow_name LIKE @q ESCAPE '!' OR experiment_id LIKE @q ESCAPE '!' OR operator_name LIKE @q ESCAPE '!' OR project_name LIKE @q ESCAPE '!' " +
                      "OR result_message LIKE @q ESCAPE '!' OR error_message LIKE @q ESCAPE '!')");
            args.Add(("@q", "%" + q.Q.Trim().Replace("!", "!!").Replace("%", "!%").Replace("_", "!_") + "%"));
        }
        var w = where.Count == 0 ? "" : " WHERE " + string.Join(" AND ", where);

        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        int total;
        await using (var count = Command(c, null, "SELECT COUNT(*) FROM experiment_records" + w, args.ToArray()))
            total = Convert.ToInt32(await count.ExecuteScalarAsync(ct).ConfigureAwait(false), CultureInfo.InvariantCulture);

        args.Add(("@limit", limit));
        args.Add(("@offset", offset));
        var items = new List<ExperimentDto>();
        await using (var cmd = Command(c, null, $"SELECT {RunColumns} FROM experiment_records{w} ORDER BY start_time DESC, id DESC LIMIT @limit OFFSET @offset", args.ToArray()))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
            while (await r.ReadAsync(ct).ConfigureAwait(false)) items.Add(ReadRun(r));
        var results = await ResultsAsync(c, items.Select(i => i.RunId).ToList(), ct).ConfigureAwait(false);
        items = items.Select(i => results.TryGetValue(i.RunId, out var rs) ? i with { Results = rs } : i).ToList();
        return new ExperimentPageDto(total, offset, limit, items);
    }

    public async Task<ExperimentFacetsDto> FacetsAsync(CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        var flows = await StringsAsync(c, "SELECT DISTINCT flow_name FROM experiment_records ORDER BY flow_name", ct).ConfigureAwait(false);
        var people = await StringsAsync(c, "SELECT DISTINCT operator_name FROM experiment_records WHERE operator_name IS NOT NULL ORDER BY operator_name", ct).ConfigureAwait(false);
        DateTimeOffset? first = null;
        int total;
        await using (var cmd = Command(c, null, "SELECT MIN(start_time), COUNT(*) FROM experiment_records"))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
        {
            await r.ReadAsync(ct).ConfigureAwait(false);
            first = ReadTime(r, 0);
            total = Convert.ToInt32(r.GetValue(1), CultureInfo.InvariantCulture);
        }
        return new ExperimentFacetsDto(flows, people, first, total);
    }

    private static async Task<List<string>> StringsAsync(DbConnection c, string sql, CancellationToken ct)
    {
        var list = new List<string>();
        await using var cmd = Command(c, null, sql);
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
            if (!r.IsDBNull(0)) list.Add(r.GetString(0));
        return list;
    }

    /// <summary>好几次运行一起读（批量导出用）：一条查询拿概要，一条拿结果；库里没有的不在结果里。</summary>
    public async Task<IReadOnlyDictionary<string, ExperimentDto>> GetManyAsync(IReadOnlyList<string> runIds, CancellationToken ct)
    {
        var map = new Dictionary<string, ExperimentDto>(StringComparer.Ordinal);
        if (runIds.Count == 0) return map;
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        var names = runIds.Select((_, i) => "@r" + i).ToList();
        await using (var cmd = Command(c, null, $"SELECT {RunColumns} FROM experiment_records WHERE experiment_id IN ({string.Join(",", names)})",
                         runIds.Select((id, i) => ("@r" + i, (object?)id)).ToArray()))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
            while (await r.ReadAsync(ct).ConfigureAwait(false)) { var e = ReadRun(r); map[e.RunId] = e; }
        var results = await ResultsAsync(c, map.Keys.ToList(), ct).ConfigureAwait(false);
        foreach (var (id, rs) in results) if (map.TryGetValue(id, out var e)) map[id] = e with { Results = rs };
        return map;
    }

    public async Task<ExperimentDto?> GetAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        return await GetRunAsync(c, runId, ct).ConfigureAwait(false);
    }

    private static async Task<ExperimentDto?> GetRunAsync(DbConnection c, string runId, CancellationToken ct)
    {
        ExperimentDto run;
        await using (var cmd = Command(c, null, $"SELECT {RunColumns} FROM experiment_records WHERE experiment_id=@id", ("@id", runId)))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
        {
            if (!await r.ReadAsync(ct).ConfigureAwait(false)) return null;
            run = ReadRun(r);
        }
        var results = await ResultsAsync(c, new[] { runId }, ct).ConfigureAwait(false);
        return results.TryGetValue(runId, out var rs) ? run with { Results = rs } : run;
    }

    /// <summary>一次运行的全部记录（不含读数本身，读数按需用 SeriesAsync 取）。没有这次运行返回 null。</summary>
    public async Task<ExperimentDetailDto?> DetailAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        var run = await GetRunAsync(c, runId, ct).ConfigureAwait(false);
        if (run == null) return null;

        var devices = new List<ExperimentDeviceDto>();
        await using (var cmd = Command(c, null, "SELECT devices FROM experiment_records WHERE experiment_id=@id", ("@id", runId)))
            if (await cmd.ExecuteScalarAsync(ct).ConfigureAwait(false) is string json && json.Length > 0)
                devices = JsonSerializer.Deserialize<List<ExperimentDeviceDto>>(json, Json) ?? new();
        // 停过的几段（曲线上画）
        await using (var cmd = Command(c, null, "SELECT pauses FROM experiment_records WHERE experiment_id=@id", ("@id", runId)))
            if (await cmd.ExecuteScalarAsync(ct).ConfigureAwait(false) is string pj && pj.Length > 0)
                try { run = run with { Pauses = JsonSerializer.Deserialize<List<PauseSpanDto>>(pj, Json) }; } catch (JsonException) { }
        // 原始读数按保留设置删掉的时间
        await using (var cmd = Command(c, null, "SELECT readings_cleared_at FROM experiment_records WHERE experiment_id=@id", ("@id", runId)))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
            if (await r.ReadAsync(ct).ConfigureAwait(false) && ReadTime(r, 0) is { } cleared) run = run with { ReadingsClearedAt = cleared };
        // 开始时的报警限值（曲线上的红线）
        await using (var cmd = Command(c, null, "SELECT limits FROM experiment_records WHERE experiment_id=@id", ("@id", runId)))
            if (await cmd.ExecuteScalarAsync(ct).ConfigureAwait(false) is string lj && lj.Length > 0)
                try { run = run with { Limits = JsonSerializer.Deserialize<List<TagLimitDto>>(lj, Json) }; } catch (JsonException) { }

        var nodes = await NodesAsync(c, runId, ct).ConfigureAwait(false);

        var variables = new List<VariableRecordDto>();
        await using (var cmd = Command(c, null, "SELECT variable_name, variable_value, variable_type, source_node_id, timestamp FROM experiment_variables WHERE experiment_id=@id ORDER BY timestamp, id", ("@id", runId)))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
            while (await r.ReadAsync(ct).ConfigureAwait(false))
                variables.Add(new VariableRecordDto(r.GetString(0), r.IsDBNull(1) ? null : r.GetString(1), r.GetString(2), Str(r, 3), ReadTime(r, 4)!.Value));

        var alarms = new List<ExperimentAlarmDto>();
        await using (var cmd = Command(c, null,
                         "SELECT alarm_id, title, priority, source, device_name, tag_name, value, limit_value, unit, raised_at, returned_at, acked_at, acked_by, context " +
                         "FROM experiment_alarms WHERE experiment_id=@id ORDER BY raised_at, id", ("@id", runId)))
        await using (var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false))
            while (await r.ReadAsync(ct).ConfigureAwait(false))
                alarms.Add(new ExperimentAlarmDto(r.GetString(0), r.GetString(1),
                    Enum.TryParse<AlarmPriority>(r.GetString(2), out var p) ? p : AlarmPriority.Info,
                    Enum.TryParse<AlarmSource>(r.GetString(3), out var s) ? s : AlarmSource.Flow,
                    Str(r, 4), Str(r, 5), Dbl(r, 6), Dbl(r, 7), Str(r, 8), ReadTime(r, 9)!.Value, ReadTime(r, 10), ReadTime(r, 11), Str(r, 12), Str(r, 13)));

        var notes = await NotesAsync(c, runId, ct).ConfigureAwait(false);
        var series = await SeriesInfoAsync(c, runId, ct).ConfigureAwait(false);

        // 旧程序写的没有设备列表：从步骤和读数里凑
        if (devices.Count == 0)
            devices = nodes.Where(n => n.DeviceId != null).Select(n => (n.DeviceId!, n.DeviceName))
                .Concat(series.Select(s => (s.DeviceId, s.DeviceName)))
                .GroupBy(x => x.Item1).Select(g => new ExperimentDeviceDto(g.Key, g.Select(x => x.Item2).FirstOrDefault(n => n != null))).ToList();

        return new ExperimentDetailDto(run, devices, nodes, variables, alarms, notes, series, Pending: false);
    }

    public async Task<IReadOnlyList<NodeRecordDto>> NodesAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        return await NodesAsync(c, runId, ct).ConfigureAwait(false);
    }

    private static async Task<List<NodeRecordDto>> NodesAsync(DbConnection c, string runId, CancellationToken ct)
    {
        var nodes = new List<NodeRecordDto>();
        await using var cmd = Command(c, null,
            "SELECT execution_order, node_id, node_name, node_path, node_type, device_id, device_name, command_name, node_status, is_successful, start_time, end_time, duration_ms, " +
            "attempt, error_message, input_parameters, output_parameters FROM experiment_node_records WHERE experiment_id=@id ORDER BY execution_order, id", ("@id", runId));
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
        {
            var status = Str(r, 8) is { } st && Enum.TryParse<NodeRunStatus>(st, out var s) ? s
                : Bool(r, 9) ? NodeRunStatus.Succeeded : NodeRunStatus.Failed;
            nodes.Add(new NodeRecordDto(runId, Convert.ToInt32(r.GetValue(0), CultureInfo.InvariantCulture), r.GetString(1), r.GetString(2), Str(r, 3) ?? "",
                r.GetString(4), Str(r, 5), Str(r, 6), Str(r, 7), status, ReadTime(r, 10)!.Value, ReadTime(r, 11), Dbl(r, 12),
                r.IsDBNull(13) ? 1 : Convert.ToInt32(r.GetValue(13), CultureInfo.InvariantCulture), Str(r, 14),
                Str(r, 15) is { } inp ? TryJson<Dictionary<string, string>>(inp) : null,
                Str(r, 16) is { } outp ? TryJson<Dictionary<string, object?>>(outp) : null));
        }
        return nodes;
    }

    public async Task<int> MaxSeqAsync(string runId, CancellationToken ct)
    {
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        await using var cmd = Command(c, null, "SELECT MAX(execution_order) FROM experiment_node_records WHERE experiment_id=@id", ("@id", runId));
        var v = await cmd.ExecuteScalarAsync(ct).ConfigureAwait(false);
        return v is null or DBNull ? 0 : Convert.ToInt32(v, CultureInfo.InvariantCulture);
    }

    private static async Task<List<ExperimentNoteDto>> NotesAsync(DbConnection c, string runId, CancellationToken ct)
    {
        var notes = new List<ExperimentNoteDto>();
        await using var cmd = Command(c, null, "SELECT id, note, author, created_at FROM experiment_notes WHERE experiment_id=@id ORDER BY created_at, id", ("@id", runId));
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
            notes.Add(new ExperimentNoteDto(Convert.ToInt64(r.GetValue(0), CultureInfo.InvariantCulture), runId, r.GetString(1), r.GetString(2), ReadTime(r, 3)!.Value));
        return notes;
    }

    private static async Task<List<SeriesInfoDto>> SeriesInfoAsync(DbConnection c, string runId, CancellationToken ct)
    {
        var list = new List<SeriesInfoDto>();
        await using var cmd = Command(c, null,
            "SELECT device_id, parameter_name, MAX(device_name), MAX(display_name), MAX(unit), COUNT(*), MIN(timestamp), MAX(timestamp) FROM experiment_device_data " +
            "WHERE experiment_id=@id AND node_id IS NULL GROUP BY device_id, parameter_name ORDER BY device_id, parameter_name", ("@id", runId));
        await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
        while (await r.ReadAsync(ct).ConfigureAwait(false))
        {
            var dev = r.GetString(0);
            var name = r.GetString(1);
            list.Add(new SeriesInfoDto($"{dev}.{name}", dev, Str(r, 2), Str(r, 3) ?? name, Str(r, 4),
                Convert.ToInt32(r.GetValue(5), CultureInfo.InvariantCulture), ReadTime(r, 6), ReadTime(r, 7)));
        }
        return list;
    }

    /// <summary>
    /// 一路读数（Tag = 设备ID.参数名；设备 ID 里可能有点，按最后一个点分）。点太多时按时间分段，每段保留最小和最大值（和实时曲线一样）。
    /// maxPoints ≤ 0 表示全要（导出原始数据用）。
    /// </summary>
    /// <summary>
    /// 一路读数。from / to 给了就只取这段（含两头），数据页看最近 10 min 时不用把全程都读出来。
    /// edges：再带上这一段前、后最近的各一笔（画图用，线能画到边上；导出不要）。
    /// </summary>
    public async Task<TagHistoryDto?> SeriesAsync(string runId, string tag, int maxPoints, bool simulation, CancellationToken ct,
        DateTimeOffset? from = null, DateTimeOffset? to = null, bool edges = false)
    {
        var dot = tag.LastIndexOf('.');
        if (dot <= 0 || dot == tag.Length - 1) return null;
        var dev = tag[..dot];
        var name = tag[(dot + 1)..];
        var q = simulation ? TagQuality.Simulated : TagQuality.Good;
        var points = new List<TagPointDto>();
        string? unit = null;
        await using var c = await OpenAsync(ct).ConfigureAwait(false);
        const string Select = "SELECT timestamp, parameter_value, unit FROM experiment_device_data WHERE experiment_id=@id AND device_id=@dev AND parameter_name=@p AND node_id IS NULL";
        var args = new List<(string, object?)> { ("@id", runId), ("@dev", dev), ("@p", name) };
        var sql = Select;
        if (from is { } f) { sql += " AND timestamp >= @from"; args.Add(("@from", T(f))); }
        if (to is { } u) { sql += " AND timestamp <= @to"; args.Add(("@to", T(u))); }

        async Task ReadAsync(string text, List<TagPointDto> into)
        {
            await using var cmd = Command(c, null, text, args.ToArray());
            await using var r = await cmd.ExecuteReaderAsync(ct).ConfigureAwait(false);
            while (await r.ReadAsync(ct).ConfigureAwait(false))
            {
                if (!double.TryParse(r.GetString(1), NumberStyles.Float, CultureInfo.InvariantCulture, out var v) || !double.IsFinite(v)) continue;
                unit ??= Str(r, 2);
                into.Add(new TagPointDto(ReadTime(r, 0)!.Value, v, q));
            }
        }

        await ReadAsync(sql + " ORDER BY timestamp, id", points);
        if (!edges || (from == null && to == null)) return points.Count == 0 ? null : new TagHistoryDto(tag, unit ?? "", maxPoints > 0 ? Downsample(points, maxPoints) : points);
        // 只取一段时：两头各多带一笔（这一段前最近的、后最近的），线才能画到边上
        var extra = new List<TagPointDto>();
        if (from != null) await ReadAsync(Select + " AND timestamp < @from ORDER BY timestamp DESC, id DESC LIMIT 1", extra);
        var before = extra.Count;
        if (to != null) await ReadAsync(Select + " AND timestamp > @to ORDER BY timestamp, id LIMIT 1", extra);
        // 先抽稀这一段，再接上两头（两头离得远也不影响这一段的分辨率）
        var list = new List<TagPointDto>(maxPoints > 0 ? Downsample(points, maxPoints) : points);
        if (before > 0) list.Insert(0, extra[0]);
        if (extra.Count > before) list.Add(extra[before]);
        return list.Count == 0 ? null : new TagHistoryDto(tag, unit ?? "", list);
    }

    /// <summary>按时间分成 maxPoints/2 段，每段留最小和最大（按原来的先后），尖峰不会被抽掉。</summary>
    internal static IReadOnlyList<TagPointDto> Downsample(List<TagPointDto> points, int maxPoints)
    {
        if (points.Count <= maxPoints || maxPoints < 4) return points;
        var buckets = maxPoints / 2;
        var t0 = points[0].T.UtcTicks;
        var span = Math.Max(1, points[^1].T.UtcTicks - t0);
        var result = new List<TagPointDto>(maxPoints + 2);
        int i = 0;
        for (int b = 0; b < buckets && i < points.Count; b++)
        {
            var end = t0 + span * (b + 1) / buckets;
            TagPointDto? min = null, max = null;
            int minI = 0, maxI = 0;
            for (; i < points.Count && (points[i].T.UtcTicks <= end || b == buckets - 1); i++)
            {
                var p = points[i];
                if (min == null || p.V < min.V) { min = p; minI = i; }
                if (max == null || p.V > max.V) { max = p; maxI = i; }
            }
            if (min == null) continue;
            if (ReferenceEquals(min, max)) result.Add(min);
            else if (minI < maxI) { result.Add(min); result.Add(max!); }
            else { result.Add(max!); result.Add(min); }
        }
        return result;
    }

    // ================= 小工具 =================

    /// <summary>
    /// 是不是记录本身的问题（再试也写不进去）：太长、外键对不上、值不对、重复……
    /// 连不上、超时、死锁这些不算（等一会儿再写就行）。
    /// </summary>
    public static bool IsDataError(Exception ex) => ex switch
    {
        MySqlException m => m.Number is 1048 or 1062 or 1264 or 1292 or 1366 or 1406 or 1452 or 3140,
        SqliteException l => l.SqliteErrorCode is 19 or 20 or 25,   // 约束、类型不对、范围
        _ => false,
    };

    private static DbCommand Command(DbConnection c, DbTransaction? tx, string sql, params (string Name, object? Value)[] args)
    {
        var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        cmd.Transaction = tx;
        foreach (var (name, value) in args)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = name;
            p.Value = value ?? DBNull.Value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }

    private static async Task ExecAsync(DbConnection c, DbTransaction? tx, string sql, CancellationToken ct)
    {
        await using var cmd = Command(c, tx, sql);
        await cmd.ExecuteNonQueryAsync(ct).ConfigureAwait(false);
    }

    // 时间：两种库都存本地时间。SQLite 存成可以按字符串排序的文本
    private object? T(DateTimeOffset? t)
    {
        if (t is not { } v) return null;
        var local = v.ToLocalTime().DateTime;
        return Kind == Dialect.MySql ? DateTime.SpecifyKind(local, DateTimeKind.Unspecified) : local.ToString("yyyy-MM-dd HH:mm:ss.fff", CultureInfo.InvariantCulture);
    }

    private static DateTimeOffset? ReadTime(DbDataReader r, int i)
    {
        if (r.IsDBNull(i)) return null;
        var raw = r.GetValue(i);
        var dt = raw switch
        {
            DateTime d => d,
            string s => DateTime.Parse(s, CultureInfo.InvariantCulture, DateTimeStyles.None),
            _ => Convert.ToDateTime(raw, CultureInfo.InvariantCulture),
        };
        dt = DateTime.SpecifyKind(dt, DateTimeKind.Unspecified);
        return new DateTimeOffset(dt, TimeZoneInfo.Local.GetUtcOffset(dt));
    }

    private static ExperimentDto ReadRun(DbDataReader r)
    {
        var end = ReadTime(r, 8);
        var state = Str(r, 5) ?? (end == null ? "Unknown" : Bool(r, 18) ? nameof(FlowRunState.Completed) : Str(r, 13) != null ? nameof(FlowRunState.Error) : nameof(FlowRunState.Stopped));
        var overrides = Str(r, 16) is { } o ? TryJson<Dictionary<string, string>>(o) : null;
        return new ExperimentDto(
            RunId: r.GetString(0), FlowName: r.GetString(1), ProjectId: Str(r, 2), ProjectName: Str(r, 3), FlowVersion: Str(r, 4), State: state,
            Simulation: Bool(r, 6), StartedAt: ReadTime(r, 7)!.Value, EndedAt: end, DurationSeconds: Dbl(r, 9),
            TotalNodes: Convert.ToInt32(r.GetValue(10), CultureInfo.InvariantCulture), CompletedNodes: Convert.ToInt32(r.GetValue(11), CultureInfo.InvariantCulture),
            Message: Str(r, 12), Error: Str(r, 13), StartedBy: Str(r, 14), Terminal: Str(r, 15),
            ParameterOverrides: overrides ?? new Dictionary<string, string>(), Recovered: !r.IsDBNull(17) && Bool(r, 17));
    }

    private static T? TryJson<T>(string json) where T : class
    {
        try { return JsonSerializer.Deserialize<T>(json, Json); }
        catch (JsonException) { return null; }
    }

    private static string? Str(DbDataReader r, int i) => r.IsDBNull(i) ? null : Convert.ToString(r.GetValue(i), CultureInfo.InvariantCulture);
    private static double? Dbl(DbDataReader r, int i) => r.IsDBNull(i) ? null : Convert.ToDouble(r.GetValue(i), CultureInfo.InvariantCulture);
    private static bool Bool(DbDataReader r, int i) => !r.IsDBNull(i) && Convert.ToInt64(r.GetValue(i), CultureInfo.InvariantCulture) != 0;
    private static double? Finite(double? v) => v is { } d && double.IsFinite(d) ? d : null;
    private static string? Cut(string? s, int max) => s == null || s.Length <= max ? s : s[..max];
}
