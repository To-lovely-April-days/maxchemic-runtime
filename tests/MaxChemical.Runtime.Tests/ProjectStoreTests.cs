using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

public class ProjectStoreTests
{
    private static (ProjectStore Store, string Dir) New()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-projects-tests", Guid.NewGuid().ToString("N"));
        return (new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = dir }), NullLogger<ProjectStore>.Instance), dir);
    }

    [Fact]
    public void Create_list_save_and_delete_to_trash()
    {
        var (store, dir) = New();
        var id = store.Create("两段加氢");
        var id2 = store.Create("两段加氢");
        Assert.Equal("两段加氢", id);
        Assert.Equal("两段加氢_2", id2);

        store.Save(id, Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        var list = store.List(null);
        Assert.Equal(2, list.Count);
        var p = list.Single(x => x.Id == id);
        Assert.Equal(1, p.NodeCount);
        Assert.Single(p.Canvas.Devices);

        Assert.True(store.Delete(id2));
        Assert.Single(store.List(null));
        Assert.Single(Directory.GetFiles(Path.Combine(dir, ".trash")));
    }

    [Theory]
    [InlineData("../evil")]
    [InlineData("a/b")]
    [InlineData(".trash")]
    [InlineData("")]
    public void Ids_with_paths_are_refused(string id)
    {
        var (store, _) = New();
        Assert.Null(store.Read(id));
        Assert.False(store.Delete(id));
        Assert.ThrowsAny<Exception>(() => store.Save(id, Project(Array.Empty<string>(), Wait("w", 1))));
    }

    [Fact]
    public void Unreadable_archive_is_saved_nowhere()
    {
        var (store, _) = New();
        Assert.ThrowsAny<Exception>(() => store.Save("x", "{ not json"));
        Assert.Null(store.Read("x"));
    }

    [Fact]
    public void Import_and_copy_sample_get_their_own_identity()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-projects-tests", Guid.NewGuid().ToString("N"));
        var samples = Path.Combine(dir, "samples-src");
        Directory.CreateDirectory(samples);
        var json = Project(new[] { "pump1" }, Dev("a", "pump1", "Start"));
        File.WriteAllText(Path.Combine(samples, "示例一.mcp"), json);
        var store = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(dir, "p"), SamplesFolder = samples }), NullLogger<ProjectStore>.Instance);

        Assert.Equal("测试项目", Assert.Single(store.Samples()).Name);
        var a = store.Import(json, null);
        var b = store.Import(json, null);                                  // 同一个文件导两次
        Assert.Equal("测试项目", a);
        Assert.Equal("测试项目_2", b);
        Assert.Equal("p1", MaxChemical.Runtime.Core.Flows.ProjectArchive.Parse(store.Read(a)!).ProjectId);   // 第一次保留存档里的 Id
        Assert.NotEqual("p1", MaxChemical.Runtime.Core.Flows.ProjectArchive.Parse(store.Read(b)!).ProjectId); // 重了换新的

        var c = store.CopySample("示例一");
        Assert.NotEqual("p1", MaxChemical.Runtime.Core.Flows.ProjectArchive.Parse(store.Read(c)!).ProjectId);
        Assert.Equal(80, store.Import(json, new string('长', 100)).Length);   // 名字太长截短，不拒收
        Assert.Throws<FileNotFoundException>(() => store.CopySample("没有"));
        Assert.Throws<ArgumentException>(() => store.CopySample("../p/测试项目"));
        Assert.ThrowsAny<Exception>(() => store.Import("{ 不是 json", null));
    }
}
