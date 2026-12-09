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
}
