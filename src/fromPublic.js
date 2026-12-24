/** Address of a file in the public folder, also when the site lives in a sub-folder. */
export const fromPublic = (path) => (path?.startsWith('/') ? import.meta.env.BASE_URL + path.slice(1) : path)
