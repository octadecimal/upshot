/**
 * Until the cutover, a build is a preview numbered for the slice that made it. Once `ready` is true,
 * a build takes its version from the root `package.json`.
 */
export const RELEASE: { readonly ready: boolean; readonly previewSlice: number } = { ready: false, previewSlice: 7 };
