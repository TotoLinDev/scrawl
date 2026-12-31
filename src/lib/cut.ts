/** Women's tees are fitted and shorter, men's are loose. */
export const CUTS = ["women", "men"] as const;

export type Cut = (typeof CUTS)[number];
