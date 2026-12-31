// Zod tries `new Function` to be faster. Our security rules block that, and Firefox writes an error for each try.
Object.assign(globalThis, { __zod_globalConfig: { jitless: true } })
