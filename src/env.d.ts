// Augment the ambient `import.meta.env` type. The project's tsconfig only lists
// "vue"/"node" types; Vite (and Vitest) declare `import.meta.env.MODE` via
// `vite/client`, so pull that augmentation in for type-checking.
/// <reference types="vite/client" />
