namespace BibleStudy.Application.Services;

// Places a graph's nodes so related ones sit close and the rest spread out
// (Fruchterman-Reingold). Same input, same layout.
public static class GraphLayout
{
    private const int Iterations = 300;

    // Centres of the nodes, indexed like `count`; edges are index pairs.
    // `spacing`: the distance two connected nodes settle at.
    public static (double X, double Y)[] Place(int count, IReadOnlyList<(int From, int To)> edges, double spacing)
    {
        var pos = new (double X, double Y)[count];
        var radius = spacing * Math.Max(1, count) / (2 * Math.PI);
        for (var i = 0; i < count; i++)
        {
            var angle = 2 * Math.PI * i / Math.Max(1, count);
            pos[i] = (radius * Math.Cos(angle), radius * Math.Sin(angle));
        }

        var k = spacing;
        for (var iter = 0; iter < Iterations; iter++)
        {
            var disp = new (double X, double Y)[count];
            for (var i = 0; i < count; i++)
                for (var j = i + 1; j < count; j++)
                {
                    var (dx, dy, d) = Delta(pos[i], pos[j]);
                    var push = k * k / d;
                    disp[i] = (disp[i].X + dx / d * push, disp[i].Y + dy / d * push);
                    disp[j] = (disp[j].X - dx / d * push, disp[j].Y - dy / d * push);
                }
            foreach (var (a, b) in edges)
            {
                var (dx, dy, d) = Delta(pos[a], pos[b]);
                var pull = d * d / k;
                disp[a] = (disp[a].X - dx / d * pull, disp[a].Y - dy / d * pull);
                disp[b] = (disp[b].X + dx / d * pull, disp[b].Y + dy / d * pull);
            }

            // Cools down, so it settles; a weak pull to the middle keeps
            // unconnected groups from drifting off.
            var step = k * (1 - (double)iter / Iterations);
            for (var i = 0; i < count; i++)
            {
                var (x, y) = (disp[i].X - pos[i].X * 0.05, disp[i].Y - pos[i].Y * 0.05);
                var length = Math.Max(Math.Sqrt(x * x + y * y), 1e-9);
                var move = Math.Min(length, step);
                pos[i] = (pos[i].X + x / length * move, pos[i].Y + y / length * move);
            }
        }
        return pos;
    }

    // Layers for a tree or a flow: each node one step past the furthest node
    // pointing to it (edges that close a cycle are ignored), then ordered in
    // its layer to sit near the nodes pointing to it. Slots are centred on 0.
    public static (int Layer, double Slot)[] Layer(int count, IReadOnlyList<(int From, int To)> edges)
    {
        var outgoing = Enumerable.Range(0, count).Select(_ => new List<int>()).ToArray();
        foreach (var (a, b) in edges)
            outgoing[a].Add(b);

        // Depth-first: an edge back to a node still being visited closes a cycle.
        var state = new int[count]; // 0 new, 1 visiting, 2 done
        var order = new List<int>();
        var kept = new List<(int From, int To)>();
        void Visit(int v)
        {
            state[v] = 1;
            foreach (var w in outgoing[v])
            {
                if (state[w] == 1) continue;
                kept.Add((v, w));
                if (state[w] == 0) Visit(w);
            }
            state[v] = 2;
            order.Add(v);
        }
        for (var v = 0; v < count; v++)
            if (state[v] == 0) Visit(v);
        order.Reverse();

        var layer = new int[count];
        var parents = Enumerable.Range(0, count).Select(_ => new List<int>()).ToArray();
        foreach (var (a, b) in kept)
            parents[b].Add(a);
        foreach (var v in order)
            foreach (var p in parents[v])
                layer[v] = Math.Max(layer[v], layer[p] + 1);

        // Two sweeps down: sort each layer by where its nodes' parents sit.
        var slot = new double[count];
        var layers = Enumerable.Range(0, count).GroupBy(v => layer[v]).OrderBy(g => g.Key).Select(g => g.ToList()).ToList();
        for (var sweep = 0; sweep < 2; sweep++)
            foreach (var nodes in layers)
            {
                var sorted = nodes
                    .OrderBy(v => parents[v].Count > 0 ? parents[v].Average(p => slot[p]) : slot[v])
                    .ThenBy(v => v)
                    .ToList();
                for (var i = 0; i < sorted.Count; i++)
                    slot[sorted[i]] = i - (sorted.Count - 1) / 2.0;
            }
        return Enumerable.Range(0, count).Select(v => (layer[v], slot[v])).ToArray();
    }

    private static (double Dx, double Dy, double D) Delta((double X, double Y) a, (double X, double Y) b)
    {
        var dx = a.X - b.X;
        var dy = a.Y - b.Y;
        var d = Math.Sqrt(dx * dx + dy * dy);
        // Two nodes on the same spot are pushed apart sideways.
        return d < 0.01 ? (0.01, 0, 0.01) : (dx, dy, d);
    }
}
