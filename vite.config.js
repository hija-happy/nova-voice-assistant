import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function localChatApi() {
  return {
    name: "nova-local-chat-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split("?")[0];
        if (path !== "/api/chat" && path !== "/api/chat/") {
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
        };

        try {
          const chunks = [];
          let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size > 65536) {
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

          await import("./api/chat.js").then(({ default: handler }) =>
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

  return {
    plugins: [react(), localChatApi()],
  };
});
