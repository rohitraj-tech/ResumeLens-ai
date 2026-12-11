import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function VersionChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={170}>
      <BarChart data={data} margin={{ top: 10, right: 5, left: -25, bottom: 5 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={(value) => value.slice(5)}
          tick={{ fill: 'var(--muted)', fontSize: 10 }}
        />
        <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            color: 'var(--text)'
          }}
        />
        <Bar
          dataKey="count"
          name="Versions saved"
          fill="var(--primary)"
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
