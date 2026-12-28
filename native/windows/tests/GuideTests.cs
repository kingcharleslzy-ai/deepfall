using System.Collections.Generic;
using System.Linq;
using Deepfall;
using Newtonsoft.Json.Linq;
using Xunit;

public class GuideTests
{
    [Fact]
    public void ASecondGuideReopensTheHiddenOverlayWindow()
    {
        Assert.True(GuideModel.Reopen(started: false, visible: false)); // first plan
        Assert.False(GuideModel.Reopen(started: true, visible: true));  // replacement while still on screen
        Assert.True(GuideModel.Reopen(started: true, visible: false));  // Clear() hid the WPF window; Show again
    }

    [Fact]
    public void ParsesRichGuidePlanAndKeepsLegacyPayload()
    {
        var message = JObject.Parse(@"{
          ""pid"": 42, ""windowId"": 9001, ""gen"": 7, ""window"": [100, 80, 900, 700], ""duration"": 0,
          ""marks"": [
            { ""type"": ""box"", ""rect"": [300, 200, 48, 44], ""color"": ""#00e5ff"" },
            { ""type"": ""arrow"", ""rect"": [300, 200, 48, 44], ""color"": ""#00e5ff"", ""side"": ""bottom"" },
            { ""type"": ""bubble"", ""rect"": [300, 200, 48, 44], ""text"": ""  Select   the tool  "", ""color"": ""#ffd60a"", ""tone"": ""dark"", ""fontSize"": 22 },
            { ""type"": ""note"", ""text"": ""Tip: press W"", ""fontSize"": 26, ""typing"": false },
            { ""type"": ""ellipse"", ""rect"": [300, 200, 48, 44], ""color"": ""#ff453a"" },
            { ""type"": ""underline"", ""rect"": [300, 260, 180, 20], ""color"": ""#32d74b"" },
            { ""type"": ""highlight"", ""rect"": [260, 180, 260, 80], ""color"": ""#ffe66d"" },
            { ""type"": ""spot"", ""rect"": [320, 210, 20, 20], ""color"": ""#bf5af2"" }
          ]
        }");
        var plan = GuideModel.Parse(message)!;
        Assert.Equal(42, plan.Pid);
        Assert.Equal(9001, plan.WindowId);
        Assert.Equal(0, plan.Duration);
        Assert.Equal(8, plan.Marks.Count);
        Assert.Equal(new[] { "box", "arrow", "bubble", "note", "ellipse", "underline", "highlight", "spot" }, plan.Marks.Select(m => m.Kind));
        Assert.Equal("#00E5FF", plan.Marks[0].Color);
        Assert.Equal("bottom", plan.Marks[1].Side);
        Assert.Equal("Select the tool", plan.Marks[2].Text);
        Assert.Equal("dark", plan.Marks[2].Tone);
        Assert.Equal(22, plan.Marks[2].FontSize);
        Assert.True(plan.Marks[2].Typing);
        Assert.Equal("note", plan.Marks[3].Kind);
        Assert.Equal("#FFE66D", plan.Marks[3].Color);
        Assert.Equal(26, plan.Marks[3].FontSize);
        Assert.False(plan.Marks[3].Typing);
        Assert.Null(plan.Marks[3].Rect);

        var legacy = GuideModel.Parse(JObject.Parse(@"{ ""pid"": 1, ""windowId"": 2, ""window"": [0,0,500,400], ""rect"": [10,20,30,40] }"), "Press this")!;
        Assert.Equal(2, legacy.Marks.Count);
        Assert.Equal("box", legacy.Marks[0].Kind);
        Assert.Equal("Press this", legacy.Marks[1].Text);
        Assert.True(legacy.Marks[1].Typing);
        Assert.Equal(30, legacy.Duration);
        Assert.Null(GuideModel.Parse(JObject.Parse(@"{ ""window"": [0,0,0,400] }")));
        Assert.Null(GuideModel.Parse(JObject.Parse(@"{ ""window"": [0,0,500,400], ""marks"": [] }")));

        // A dense 32-item inventory uses one note + one arrow per item in a single 64-mark plan; nothing is dropped.
        var denseMarks = new JArray();
        for (var i = 0; i < 32; i++)
        {
            var rect = new JArray(100 + (i % 8) * 60, 100 + (i / 8) * 60, 48, 48);
            denseMarks.Add(new JObject { ["type"] = "note", ["rect"] = rect, ["text"] = "项目" + i, ["typing"] = false });
            denseMarks.Add(new JObject { ["type"] = "arrow", ["rect"] = rect, ["color"] = "#00E5FF" });
        }
        var dense = GuideModel.Parse(new JObject { ["pid"] = 1, ["windowId"] = 2, ["window"] = new JArray(0, 0, 1000, 800), ["marks"] = denseMarks })!;
        Assert.Equal(64, dense.Marks.Count);
        Assert.Equal(32, dense.Marks.Count(m => m.Kind == "note"));
        Assert.Equal(32, dense.Marks.Count(m => m.Kind == "arrow"));
        Assert.False(dense.Marks[0].Typing);
        Assert.NotNull(dense.Marks[0].Rect);
        Assert.Equal(dense.Marks[0].Rect, dense.Marks[1].Rect);
    }

    [Fact]
    public void DropsUnsafeMarksAndFallsBackToAReadableColour()
    {
        var message = JObject.Parse(@"{
          ""pid"": 42, ""windowId"": 9001, ""window"": [100, 80, 900, 700],
          ""marks"": [
            { ""type"": ""box"", ""rect"": [300, 200, 48, 44], ""color"": ""not-a-colour"", ""side"": ""middle"" },
            { ""type"": ""bubble"", ""text"": ""   "" },
            { ""type"": ""script"", ""rect"": [1,2,3,4] },
            { ""type"": ""arrow"" }
          ]
        }");
        var plan = GuideModel.Parse(message)!;
        Assert.Single(plan.Marks);
        Assert.Equal("box", plan.Marks[0].Kind);
        Assert.Equal("#FFD60A", plan.Marks[0].Color);
        Assert.Equal("auto", plan.Marks[0].Side);
    }

    [Fact]
    public void BubbleFallsToTheOtherSideAndArrowStopsAtTheTargetEdge()
    {
        var visible = new GuideBox(0, 0, 1000, 800);
        var anchor = new GuideBox(400, 20, 100, 50);
        // No room above the control: auto must pick below and still stay inside the screen.
        var placed = GuideModel.Place(anchor, 260, 80, "auto", 40, visible);
        Assert.True(placed.Y >= anchor.Bottom + 39, placed.ToArray().ToString());
        Assert.InRange(placed.X, 10, 10 + 1000 - 260);
        Assert.InRange(placed.Bottom, 0, 800);

        // A bubble whose bottom edge faces the target: the arrow starts there, and ends on the frame's outer edge.
        var bubble = new GuideBox(300, 100, 200, 80);
        var edge = GuideModel.Edge(bubble, 400, 300);
        Assert.InRange(edge.y, 179.9, 180.1);
        Assert.InRange(edge.x, 300, 500);
        var target = new GuideBox(350, 260, 100, 60);
        var hit = GuideModel.Hit(target.Inset(-7, -7), edge.x, edge.y, target.MidX, target.MidY);
        Assert.InRange(hit.y, target.Y - 7.1, target.Y - 6.9);
        Assert.True(GuideModel.Usable(target, visible));
        Assert.False(GuideModel.Usable(new GuideBox(990, 0, 100, 100), visible));
    }

    [Fact]
    public void TypingRevealsWholeClustersAndTheCardGrowsAwayFromItsTarget()
    {
        // Empty at the start, then one whole grapheme cluster at a time; a surrogate-pair emoji is never split.
        Assert.Equal("", GuideModel.Typed("A😀B", 0, 0, true));
        Assert.Equal("A", GuideModel.Typed("A😀B", 0.12, 0, true));
        Assert.Equal("A😀", GuideModel.Typed("A😀B", 0.37, 0, true));
        Assert.Equal("A😀B", GuideModel.Typed("A😀B", 0.8, 0, true));
        Assert.Equal("A😀B", GuideModel.Typed("A😀B", 0, 0, false));
        Assert.Equal("", GuideModel.Typed("staggered note text", 0.2, 2, true));

        var target = new GuideBox(300, 300, 100, 60);
        var above = new GuideBox(200, 100, 400, 160);
        Assert.Equal("up", GuideModel.GrowMode(above, target));
        Assert.Equal("down", GuideModel.GrowMode(new GuideBox(200, 380, 400, 160), target));
        Assert.Equal("left", GuideModel.GrowMode(new GuideBox(50, 300, 220, 100), target));
        Assert.Equal("right", GuideModel.GrowMode(new GuideBox(430, 300, 220, 100), target));
        Assert.Equal("topLeft", GuideModel.GrowMode(above, null));

        var early = GuideModel.Grown(above, 40, 20, 46, 32, 60, 46, "up");
        Assert.Equal(86, early.W);
        Assert.Equal(52, early.H);
        Assert.Equal(above.MidX, early.MidX);       // stays centred over the target
        Assert.Equal(above.Bottom, early.Bottom);   // bottom edge nearest the target stays fixed
        var full = GuideModel.Grown(above, 354, 128, 46, 32, 60, 46, "up");
        Assert.Equal(above.X, full.X);
        Assert.Equal(above.Y, full.Y);
        Assert.Equal(above.W, full.W);
        Assert.Equal(above.H, full.H);

        var leftWhole = new GuideBox(50, 300, 220, 100);
        var side = GuideModel.Grown(leftWhole, 80, 50, 46, 32, 60, 46, "left");
        Assert.Equal(leftWhole.Right, side.Right);  // edge next to the target stays put while it grows left
        Assert.Equal(leftWhole.MidY, side.MidY);
    }

    [Fact]
    public void FreePlacementHandlesEveryScreenEdgeAndNeverStacksNotes()
    {
        var visible = new GuideBox(0, 0, 1440, 900);
        var targets = new List<GuideBox> {
            new GuideBox(0, 320, 72, 60),       // flush left
            new GuideBox(1368, 320, 72, 60),   // flush right
            new GuideBox(680, 0, 100, 60),     // flush top
            new GuideBox(680, 840, 100, 60),   // flush bottom
            new GuideBox(660, 400, 140, 80),   // centre
        };
        var occupied = new List<GuideBox>(targets);

        // Sticky notes and bubbles at each edge must stay fully inside the safe area and clear their target.
        foreach (var card in new[] { (w: 260.0, h: 110.0), (w: 340.0, h: 84.0), (w: 180.0, h: 150.0) })
            foreach (var target in targets)
            {
                var one = GuideModel.PlaceFree(card.w, card.h, visible, new[] { target }, target, "auto", 20);
                Assert.True(one.X >= 11.9 && one.Y >= 11.9, one.ToArray().ToString());
                Assert.True(one.Right <= visible.Right - 11.9 && one.Bottom <= visible.Bottom - 11.9, one.ToArray().ToString());
                Assert.True(GuideModel.Overlap(one, target) < 0.01, "card overlapped its edge target: " + string.Join(",", one.ToArray()));
            }

        // Five standalone notes all choose empty gaps; none overlaps a target or another note.
        for (var i = 0; i < 5; i++)
        {
            var note = GuideModel.PlaceFree(240 + i * 8, 100 + i * 4, visible, occupied, null, "auto", 20);
            Assert.True(note.X >= 11.9 && note.Y >= 11.9 && note.Right <= visible.Right - 11.9 && note.Bottom <= visible.Bottom - 11.9,
                "note left the screen: " + string.Join(",", note.ToArray()));
            foreach (var other in occupied) Assert.True(GuideModel.Overlap(note, other) < 0.01,
                "note overlapped another card: " + string.Join(",", note.ToArray()));
            occupied.Add(note);
        }

        // A model may point at the middle of a big button and still ask for side=right. That side lands on
        // the button itself; free placement must reject the colliding side and keep the note off the target.
        var button = new GuideBox(553, 310, 812, 76);
        var insidePoint = new GuideBox(1115, 344, 1, 1);
        var offButton = GuideModel.PlaceFree(127, 62, new GuideBox(0, 0, 1920, 1020),
            new List<GuideBox> { button, insidePoint }, insidePoint, "right", 34);
        Assert.True(GuideModel.Overlap(offButton, button) < 0.01, "preferred side covered the button: " + string.Join(",", offButton.ToArray()));
        var clearTarget = new GuideBox(1200, 300, 80, 60);
        var clearPoint = new GuideBox(1150, 330, 1, 1);
        var leftOfClear = GuideModel.PlaceFree(108, 60, new GuideBox(0, 0, 1920, 1020),
            new List<GuideBox> { clearTarget, clearPoint }, clearPoint, "left", 34);
        Assert.True(leftOfClear.Right <= clearTarget.X - 13.9, "clear preferred side should still be honoured: " + string.Join(",", leftOfClear.ToArray()));

        // A dense inventory: 32 individually anchored labels must all find separate nearby free-space slots,
        // never overlapping a target or another label even though the grid spans most of the window width.
        var denseVisible = new GuideBox(0, 0, 1920, 1000);
        var anchors = new List<GuideBox>();
        for (var i = 0; i < 32; i++) anchors.Add(new GuideBox(950 + (i % 9) * 72, 520 + (i / 9) * 72, 56, 56));
        var denseOccupied = new List<GuideBox>(anchors);
        for (var i = 0; i < anchors.Count; i++)
        {
            var note = GuideModel.PlaceFree(108 + (i % 3) * 18, 48, denseVisible, denseOccupied, anchors[i], "auto", 18);
            Assert.True(note.X >= 11.9 && note.Y >= 11.9 && note.Right <= denseVisible.Right - 11.9 && note.Bottom <= denseVisible.Bottom - 11.9,
                "dense note left the screen: " + string.Join(",", note.ToArray()));
            foreach (var other in denseOccupied) Assert.True(GuideModel.Overlap(note, other) < 0.01,
                "dense note overlapped a target/earlier note: " + string.Join(",", note.ToArray()));
            denseOccupied.Add(note);
        }
    }
}
