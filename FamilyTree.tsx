import type { World, Person } from "./sim";

export function FamilyTree({
  w,
  person: p,
  select,
  details,
}: {
  w: World;
  person: Person;
  select: (id: number) => void;
  details: () => void;
}) {
  const parents = p.parents;
  const grandparents = [
    ...new Set(parents.flatMap((id) => w.people[id].parents)),
  ];
  const rows = [
    { title: "祖父母", ids: grandparents },
    { title: "親", ids: parents },
    { title: "本人・配偶者", ids: [p.id, p.mate].filter((id) => id >= 0) },
    { title: "子", ids: p.kids },
  ].filter((r) => r.ids.length);
  const columns = Math.max(3, ...rows.map((r) => r.ids.length));
  // Anchor connectors to the center of each card across all viewport sizes.
  const center = (index: number, total: number) =>
    ((index + 0.5) * 100) / total;
  return (
    <>
      <div className="lineage-head">
        <strong>
          {p.name} #{p.id}
        </strong>
        <button onClick={details}>本人の詳細</button>
      </div>
      <small>
        名前を選ぶと、その人を中心に家系をたどれます。† は故人です。
      </small>
      <div className="lineage-frame" key={p.id}>
        <div style={{ minWidth: columns * 74 }}>
          {rows.map(({ title, ids }, i) => {
            const above = rows[i - 1]?.ids ?? [];
            return (
              <div className="generation" aria-label={title} key={title}>
                {i > 0 && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 26"
                    preserveAspectRatio="none"
                  >
                    {ids.flatMap((id, k) =>
                      w.people[id].parents.map((parent) => {
                        const index = above.indexOf(parent);
                        if (index < 0) return null;
                        const x1 = center(index, above.length),
                          x2 = center(k, ids.length);
                        return (
                          <path
                            key={id + "-" + parent}
                            d={
                              "M" +
                              x1 +
                              " 0 C" +
                              x1 +
                              " 16 " +
                              x2 +
                              " 10 " +
                              x2 +
                              " 26"
                            }
                            vectorEffect="non-scaling-stroke"
                          />
                        );
                      }),
                    )}
                  </svg>
                )}
                {ids.map((id) => {
                  const q = w.people[id],
                    active = id === p.id;
                  const label = active
                    ? "本人"
                    : p.mate === id
                      ? "配偶者"
                      : title;
                  return (
                    <div key={id}>
                      <button
                        aria-current={active}
                        className={active ? "active" : ""}
                        onClick={() => select(id)}
                      >
                        <small>{label}</small>
                        <b>
                          {q.name}
                          {q.dead ? " †" : ""}
                        </b>
                        <small>
                          #{id} ・ {Math.floor(q.age)}歳
                        </small>
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
