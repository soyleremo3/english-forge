import { type ChartType, type Task1Data, task1DataShape } from "@/lib/ielts/chart-data";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, learnerDataBlock } from "./common";

// IELTS Writing Task 1 (Academic) verisi (SPEC 9.1): yapay zekâ YALNIZCA veri üretir, grafiği uygulama çizer.
// Model biçimi (`task1DataShape`) ile döner; anlam kuralları (eşit seriler, pie ~100) sunucuda ayrıca denetlenir.

export function ieltsTask1DataSystem(): string {
  return `You create the DATA for one IELTS Academic Writing Task 1 practice question. The app draws the chart itself from your data; you never describe or draw it.

Return:
- chart_type: exactly the type given in "chart_type".
- title: a short English title of what the chart shows, with place and time (e.g. "Average weekly hours of exercise by age group in one country, 2015 and 2025"). Do not start with "The chart".
- x_label: the category axis name (e.g. "Year", "Age group"), or null for pie and table.
- y_label: the value axis name (e.g. "Percentage of students"), or null for pie and table.
- unit: the unit of every value, e.g. "%", "millions", "tonnes", "hours", "people".
- categories: 3-7 short category names (years in order for a line chart; at least 4 for a line chart).
- series: 1-3 series (exactly 1 for pie), each { name, values }. values has EXACTLY one number per category, in the same order.

Rules for the numbers:
- Realistic, made-up but plausible figures. No real company or brand names, no politics or elections.
- All values are 0 or more. Percentages are at most 100. For a pie chart the values add up to 100.
- Make the data interesting to describe: a clear main trend, at least one comparison, one exception or crossover.
- Use whole numbers or at most one decimal place.
- Topics: education, environment, transport, energy, technology, tourism, health, sport, cities, food, science. Avoid the titles listed in "avoid".

${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

/** Modele verilen şema: yalnızca biçim (anlam kuralları sonra, src/lib/ielts/chart-data.ts). */
export const ieltsTask1DataSchema = task1DataShape;

export type Task1DataRequest = { chart_type: ChartType; avoid: string[] };

export function ieltsTask1DataPrompt(input: Task1DataRequest): string {
  return `Create the data.\n${learnerDataBlock(input)}`;
}

/** Testlerde gerçek model yerine: geçerli, deterministik bir çizgi grafik verisi. */
export function mockTask1Data(): Task1Data {
  return {
    chart_type: "line",
    title: "Mock data: Number of visitors to two city museums, 2010-2025",
    x_label: "Year",
    y_label: "Visitors (thousands)",
    unit: "thousands",
    categories: ["2010", "2015", "2020", "2025"],
    series: [
      { name: "Science Museum", values: [120, 150, 90, 210] },
      { name: "Art Gallery", values: [200, 180, 60, 170] },
    ],
  };
}
