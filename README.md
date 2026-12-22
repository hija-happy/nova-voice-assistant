# Nova Voice Assistant

Nova is a mobile-friendly voice assistant built with React and Vite. It uses the browser's built-in speech recognition and speech synthesis, with Gemini 3.5 Flash-Lite for responses. The API key stays in a server-side environment variable and is never sent to the browser.

## Features

- Speech input and spoken responses in English, Malayalam, and Hindi
- Optional reply-language detection switches to Malayalam or Hindi when the input script is clear; otherwise the selected language is used. Turn detection off to force the selected language for replies and speech
- Choose General Assistant, Coding Assistant, Learning Tutor, or Professional Assistant; each conversation saves its own mode
- Choose Short, Balanced, or Detailed replies; each conversation remembers its response length while keeping answers speakable
- Tap the microphone once to listen continuously; speech sends after a brief pause, and listening resumes after replies when auto-listening is enabled
- Conversation messages persist in this browser across refreshes
- Create, rename, delete, search, and export saved conversations as TXT or JSON
- Clear all saved history with confirmation
- Interrupt spoken replies and choose a browser voice, speech speed, pitch, and volume
- Voice settings are saved in this browser
- Tap the microphone again to stop listening
- Type messages or switch back to speech; both use the same conversation context
- Live speech transcript and visible conversation history
- Gemini API responses using `gemini-3.5-flash-lite`
- AI replies stream into the conversation and are spoken sentence by sentence; stop response cancels generation and speech
- Optional live web search with inline citations and source links (requires a server-side Tavily API key)
- Friendly handling for microphone, network, and API errors
- Installable PWA shell for supported browsers

Speech recognition support depends on the browser. Chrome on desktop or Android is recommended. An internet connection and a Gemini API key are needed for AI responses.

The Gemini API currently offers a free tier for this model, subject to Google's quotas and terms. Google may use prompts and responses from unpaid API usage to improve its products, so don't submit sensitive or confidential information.
Conversation history is stored in this browser; clearing its site data removes the saved history. Existing single-chat history is migrated automatically when the app loads.

## Run locally

1. Install Node.js and create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In the project folder, install dependencies:

   ```sh
   npm install
   ```

3. Add your key to the ignored `.env` file in the project folder:

   ```dotenv
   GEMINI_API_KEY=your_gemini_api_key
   TAVILY_API_KEY=your_tavily_api_key
   ```

   `TAVILY_API_KEY` is optional. Create a key in [Tavily](https://app.tavily.com/) to enable live search. Tavily currently lists a free tier with 1,000 monthly credits and no credit card requirement; provider limits and terms can change. Never commit `.env` or expose either key in frontend code.

4. Start the app and local API route:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite. The development server routes `/api/chat` through the same handler used by Vercel.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. In the project's **Settings → Environment Variables**, add `GEMINI_API_KEY` with your Gemini key. Select the environments you want to use.
4. To enable live web search, also add `TAVILY_API_KEY` with your Tavily key. Search remains optional; leave it unset and keep the search toggle off to use Nova without search.
5. Deploy or redeploy the project.
6. Open the Vercel URL in Chrome on your phone. Use the browser's **Add to Home screen** action to install it.

## Portfolio summary

Nova demonstrates a responsive React interface, browser-native voice APIs, and a serverless integration with Gemini. Vercel stores the private API key; the static app shell can be installed as a PWA. Gemini free-tier limits and model availability may change.
