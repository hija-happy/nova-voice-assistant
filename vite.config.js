import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function localChatApi() {
  return {
    name: "nova-local-chat-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split("?")[0];
        const isChat = path === "/api/chat" || path === "/api/chat/";
        const isTranscribe =
          path === "/api/transcribe" || path === "/api/transcribe/";
        if (!isChat && !isTranscribe) {
          next();
          return;
        }

        const apiResponse = {
          statusCode: 200,
          setHeader(name, value) {
            response.setHeader(name, value);
            return this;
          },
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            response.statusCode = this.statusCode;
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify(payload));
            return this;
          },
          write(chunk) {
            response.statusCode = this.statusCode;
            return response.write(chunk);
          },
          end() {
            response.end();
            return this;
          },
          flushHeaders() {
            response.flushHeaders?.();
          },
          on(event, listener) {
            response.on(event, listener);
            return this;
          },
          off(event, listener) {
            response.off?.(event, listener);
            return this;
          },
          removeListener(event, listener) {
            response.removeListener?.(event, listener);
            return this;
          },
          get writableEnded() {
            return response.writableEnded;
          },
        };

        try {
          const maxBytes = isTranscribe ? 5 * 1024 * 1024 : 262144;
          const chunks = [];
          let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size > maxBytes) {
              apiResponse.status(413).json({ error: "invalid_request" });
              return;
            }
            chunks.push(chunk);
          }

          try {
            request.body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            request.body = null;
          }

          const modulePath = isTranscribe
            ? "./api/transcribe.js"
            : "./api/chat.js";
          await import(modulePath).then(({ default: handler }) =>
            handler(request, apiResponse)
          );
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  if (!process.env.GEMINI_API_KEY && env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }
  if (!process.env.TAVILY_API_KEY && env.TAVILY_API_KEY) {
    process.env.TAVILY_API_KEY = env.TAVILY_API_KEY;
  }

  return {
    plugins: [react(), localChatApi()],
  };
});
