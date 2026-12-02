import { createApp } from "./app";
import type { AppDeps } from "./deps";

function buildDeps(_env: Env): AppDeps {
  return {};
}

export default {
  fetch(request, env, ctx) {
    return createApp(buildDeps(env)).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
