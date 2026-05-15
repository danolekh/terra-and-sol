declare module 'cloudflare:workers' {
  interface Hyperdrive {
    readonly connectionString: string
    readonly host: string
    readonly port: number
    readonly user: string
    readonly password: string
    readonly database: string
  }
  interface Env {
    HYPERDRIVE: Hyperdrive
    MEDIA_BASE_URL: string
  }
  export const env: Env
}
