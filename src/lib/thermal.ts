/** The landing page's one accent: a thermal ramp, cool → comfortable → warm → hot. */
export const THERMAL = ['#5ad1e6', '#7fd6a4', '#f6b649', '#f07a5f'] as const

/** CSS gradient of the ramp, left to right. */
export const THERMAL_RAMP_CSS = `linear-gradient(90deg, ${THERMAL.join(', ')})`
