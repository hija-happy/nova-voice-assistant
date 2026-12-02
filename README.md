# Nova Voice Assistant

Nova is a mobile-friendly voice assistant built with React and Vite. It uses the browser's built-in speech recognition and speech synthesis, with Gemini 3.5 Flash-Lite for responses. The API key stays in a server-side environment variable and is never sent to the browser.

## Features

- Speech input and spoken responses in English, Malayalam, and Hindi
- Tap the microphone once to listen continuously; speech sends after a brief pause, then listening resumes after Nova replies
- Tap the microphone again to stop listening
- Live speech transcript and visible conversation history
- Gemini API responses using `gemini-3.5-flash-lite`
- Friendly handling for microphone, network, and API errors
- Installable PWA shell for supported browsers

Speech recognition support depends on the browser. Chrome on desktop or Android is recommended. An internet connection and a Gemini API key are needed for AI responses.

The Gemini API currently offers a free tier for this model, subject to Google's quotas and terms. Google may use prompts and responses from unpaid API usage to improve its products, so don't submit sensitive or confidential information.

## Run locally

1. Install Node.js and create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In the project folder, install dependencies:

   ```sh
   npm install
   ```

3. Add your key to the ignored `.env` file in the project folder:

   ```dotenv
   GEMINI_API_KEY=your_gemini_api_key
   ```

   Never commit `.env` or expose this key in frontend code.

4. Start the app and local API route:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite. The development server routes `/api/chat` through the same handler used by Vercel.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. In the project's **Settings → Environment Variables**, add `GEMINI_API_KEY` with your Gemini key. Select the environments you want to use.
4. Deploy or redeploy the project.
5. Open the Vercel URL in Chrome on your phone. Use the browser's **Add to Home screen** action to install it.

## Portfolio summary

Nova demonstrates a responsive React interface, browser-native voice APIs, and a serverless integration with Gemini. Vercel stores the private API key; the static app shell can be installed as a PWA. Gemini free-tier limits and model availability may change.
