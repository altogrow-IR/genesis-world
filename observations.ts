import { create, step, terrain, live } from "./sim";
import { newScience } from "./research";
import { encode } from "./save";

// Hold every initial condition except one constant within each pair.
for (const seed of ["Eden", "Sea", "Sky"]) {
  for (const scenario of ["shortfall", "discovery"]) {
    for (const changed of [false, true]) {
      const w = create(seed),
        map = terrain(seed);
      const a = w.civs[0],
        years = scenario === "shortfall" ? 2 : 10;
      if (changed && scenario === "shortfall") w.harvest = 0;
      if (changed && scenario === "discovery") {
        a.level = 20;
        a.science = newScience(20);
      }
      for (let j = 0; j < years * 24; j++) step(w, map);
      encode(w);
      const survivors = live(w);
      console.log(
        JSON.stringify({
          seed,
          scenario,
          changed,
          years,
          population: survivors.length,
          health: survivors.length
            ? +(
                survivors.reduce((sum, p) => sum + p.hp, 0) / survivors.length
              ).toFixed(2)
            : null,
          deaths: w.stats[0],
          migrants: w.stats[1],
          farmers: survivors.filter((p) => p.job === 0).length,
          price: +a.price.toFixed(2),
          food: +a.stock[0].toFixed(2),
          trade: +a.trade.toFixed(2),
          arrivals: w.routes.delivered,
          tech: a.level,
          pay: +a.chart.reduce((sum, r) => sum + r[4], 0).toFixed(2),
        }),
      );
    }
  }
}
