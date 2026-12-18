const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

/** Whole Colombian pesos, e.g. "$ 194.800". */
export const formatCop = (value: number) => cop.format(value);
