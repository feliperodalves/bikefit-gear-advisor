import { createApp } from './app';
import { createLlmClientFromEnv } from './llm';

const port = Number(process.env.PORT ?? 3001);
const llm = createLlmClientFromEnv();

createApp(llm).listen(port, () => {
  console.log(`API on http://localhost:${port} (diagnostics: ${llm ? 'AI + deterministic guard' : 'deterministic'})`);
});
