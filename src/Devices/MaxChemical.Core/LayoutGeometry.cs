namespace MaxChemical.Core
{
    // 区域布局用的简单几何类型，取代原来的 System.Windows.Point / Size / Rect，
    // 让 Core 不再依赖 WPF。
    //
    // 字段名和 WPF 的一致（X、Y、Width、Height），System.Text.Json 序列化出来的形状
    // 与旧 .mcp 存档里的 {"X":..,"Y":..} 相同，旧存档可以直接读。
    // 用 double 而不是 System.Drawing.PointF，避免精度从 double 降到 float。

    /// <summary>二维点（像素坐标，或在 MergedRegion.Cells 里表示 列=X、行=Y）。</summary>
    public struct LayoutPoint : IEquatable<LayoutPoint>
    {
        public LayoutPoint(double x, double y)
        {
            X = x;
            Y = y;
        }

        public double X { get; set; }
        public double Y { get; set; }

        public bool Equals(LayoutPoint other) => X.Equals(other.X) && Y.Equals(other.Y);
        public override bool Equals(object? obj) => obj is LayoutPoint p && Equals(p);
        public override int GetHashCode() => HashCode.Combine(X, Y);
        public static bool operator ==(LayoutPoint a, LayoutPoint b) => a.Equals(b);
        public static bool operator !=(LayoutPoint a, LayoutPoint b) => !a.Equals(b);
        public override string ToString() => $"{X},{Y}";
    }

    /// <summary>尺寸。</summary>
    public struct LayoutSize : IEquatable<LayoutSize>
    {
        public LayoutSize(double width, double height)
        {
            Width = width;
            Height = height;
        }

        public double Width { get; set; }
        public double Height { get; set; }

        public bool Equals(LayoutSize other) => Width.Equals(other.Width) && Height.Equals(other.Height);
        public override bool Equals(object? obj) => obj is LayoutSize s && Equals(s);
        public override int GetHashCode() => HashCode.Combine(Width, Height);
        public static bool operator ==(LayoutSize a, LayoutSize b) => a.Equals(b);
        public static bool operator !=(LayoutSize a, LayoutSize b) => !a.Equals(b);
        public override string ToString() => $"{Width},{Height}";
    }

    /// <summary>矩形（左上角 + 宽高）。</summary>
    public struct LayoutRect : IEquatable<LayoutRect>
    {
        public LayoutRect(double x, double y, double width, double height)
        {
            X = x;
            Y = y;
            Width = width;
            Height = height;
        }

        public double X { get; set; }
        public double Y { get; set; }
        public double Width { get; set; }
        public double Height { get; set; }

        [System.Text.Json.Serialization.JsonIgnore] public double Left => X;
        [System.Text.Json.Serialization.JsonIgnore] public double Top => Y;
        [System.Text.Json.Serialization.JsonIgnore] public double Right => X + Width;
        [System.Text.Json.Serialization.JsonIgnore] public double Bottom => Y + Height;

        public bool Contains(LayoutPoint point) =>
            point.X >= Left && point.X <= Right && point.Y >= Top && point.Y <= Bottom;

        public bool Equals(LayoutRect other) =>
            X.Equals(other.X) && Y.Equals(other.Y) && Width.Equals(other.Width) && Height.Equals(other.Height);
        public override bool Equals(object? obj) => obj is LayoutRect r && Equals(r);
        public override int GetHashCode() => HashCode.Combine(X, Y, Width, Height);
        public static bool operator ==(LayoutRect a, LayoutRect b) => a.Equals(b);
        public static bool operator !=(LayoutRect a, LayoutRect b) => !a.Equals(b);
        public override string ToString() => $"{X},{Y},{Width},{Height}";
    }
}
