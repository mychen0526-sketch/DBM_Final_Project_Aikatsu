import type { AppVariables } from '../middleware/demo-auth.js'

/** Workers Bindings（wrangler.toml vars + .dev.vars / secrets） */
export type Bindings = {
  DATABASE_URL?: string
  APP_ENV?: string
}

export type AppEnv = {
  Bindings: Bindings
  Variables: AppVariables
}
