# Nova Voice Assistant

Nova is a mobile-friendly voice assistant built with React and Vite. It uses the browser's built-in speech recognition and speech synthesis, with Groq's free API tier for responses. The API key stays in a Vercel serverless function and is never sent to the browser.

## Features

- Speech input and spoken responses in English, Malayalam, and Hindi
- Live speech transcript and visible conversation history
- Groq chat completions using `llama-3.3-70b-versatile`
- Friendly handling for microphone, network, and API errors
- Installable PWA shell for supported browsers

Speech recognition support depends on the browser. Chrome on desktop or Android is recommended. An internet connection and a Groq API key are needed for AI responses.

## Run locally

1. Install Node.js and create a free API key at [Groq Console](https://console.groq.com/keys).
2. In the project folder, install dependencies:

   ```sh
   npm install
   ```

3. Install Vercel's CLI and link the project:

   ```sh
   npm install --global vercel
   vercel link
   ```

4. Add `GROQ_API_KEY` to the linked Vercel project's environment variables, or create a local `.env.local` file with:

   ```dotenv
   GROQ_API_KEY=your_groq_api_key
   ```

   Never commit `.env.local` or expose this key in frontend code.

5. Start the app and serverless function locally:

   ```sh
   vercel dev
   ```

   Open the local URL printed by Vercel. `npm run dev` starts only the Vite frontend; it does not run `/api/chat`.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. In the project's **Settings → Environment Variables**, add `GROQ_API_KEY` with your Groq key. Select the environments you want to use.
4. Deploy or redeploy the project.
5. Open the Vercel URL in Chrome on your phone. Use the browser's **Add to Home screen** action to install it.

## Portfolio summary

Nova demonstrates a responsive React interface, browser-native voice APIs, and a serverless integration with a hosted language model. Vercel stores the private API key; the static app shell can be installed as a PWA. Groq free-tier limits apply, and service availability and pricing may change.
