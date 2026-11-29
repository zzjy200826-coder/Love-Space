export const isPagesBuild = import.meta.env.MODE === "pages";
export const isHostedSpace = isPagesBuild || import.meta.env.MODE === "private";
