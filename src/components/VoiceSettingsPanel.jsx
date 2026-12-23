import { PERSONALITIES } from "../personality.js";
import { RESPONSE_LENGTHS } from "../responseLength.js";

/**
 * Collapsible voice, language, personality, and search settings panel.
 */
export default function VoiceSettingsPanel({
  language,
  selectedPersonality,
  onChangePersonality,
  selectedResponseLength,
  onChangeResponseLength,
  voicePreferences,
  availableVoices,
  voiceSupportsLanguage,
  onUpdateVoicePreference,
  autoDetectLanguage,
  onToggleAutoDetectLanguage,
  webSearchEnabled,
  onToggleWebSearch,
  voicePreferencesError,
}) {
  return (
    <details className="voice-settings">
      <summary>Voice controls</summary>
      <div className="voice-settings-panel">
        <label className="settings-field">
          <span>Assistant personality</span>
          <select
            aria-label="Assistant personality"
            value={selectedPersonality}
            onChange={onChangePersonality}
          >
            {PERSONALITIES.map((personality) => (
              <option key={personality.id} value={personality.id}>
                {personality.label}
              </option>
            ))}
          </select>
        </label>
        <label className="settings-field">
          <span>Response length</span>
          <select
            aria-label="Response length"
            value={selectedResponseLength}
            onChange={onChangeResponseLength}
          >
            {RESPONSE_LENGTHS.map((preference) => (
              <option key={preference.id} value={preference.id}>
                {preference.label}
              </option>
            ))}
          </select>
        </label>
        <label className="settings-field">
          <span>Browser voice</span>
          <select
            aria-label="Browser voice"
            value={voicePreferences.voiceURI}
            disabled={availableVoices.length === 0}
            onChange={(event) =>
              onUpdateVoicePreference("voiceURI", event.target.value)
            }
          >
            <option value="">Browser default</option>
            {availableVoices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
        </label>
        {availableVoices.length === 0 && (
          <p className="settings-note">
            Browser voices are not available yet; the default voice will be used.
          </p>
        )}
        {availableVoices.length > 0 &&
          !availableVoices.some((voice) =>
            voiceSupportsLanguage(voice, language.code)
          ) && (
            <p className="settings-note">
              No installed {language.label} voice was found; the browser default will be used.
            </p>
          )}
        {voicePreferences.voiceURI &&
          availableVoices.length > 0 &&
          !availableVoices.some(
            (voice) => voice.voiceURI === voicePreferences.voiceURI
          ) && (
            <p className="settings-note">
              The saved voice is unavailable. The browser default will be used.
            </p>
          )}
        <label className="settings-range">
          <span>
            Speech speed <output>{voicePreferences.rate.toFixed(1)}x</output>
          </span>
          <input
            aria-label="Speech speed"
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={voicePreferences.rate}
            onChange={(event) =>
              onUpdateVoicePreference("rate", Number(event.target.value))
            }
          />
        </label>
        <label className="settings-range">
          <span>
            Pitch <output>{voicePreferences.pitch.toFixed(1)}</output>
          </span>
          <input
            aria-label="Speech pitch"
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={voicePreferences.pitch}
            onChange={(event) =>
              onUpdateVoicePreference("pitch", Number(event.target.value))
            }
          />
        </label>
        <label className="settings-range">
          <span>
            Volume <output>{Math.round(voicePreferences.volume * 100)}%</output>
          </span>
          <input
            aria-label="Speech volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={voicePreferences.volume}
            onChange={(event) =>
              onUpdateVoicePreference("volume", Number(event.target.value))
            }
          />
        </label>
        <label className="settings-range">
          <span>
            Pause before sending{" "}
            <output>
              {(voicePreferences.silenceDelayMs / 1000).toFixed(2)}s
            </output>
          </span>
          <input
            aria-label="Pause before sending"
            type="range"
            min="500"
            max="3000"
            step="250"
            value={voicePreferences.silenceDelayMs}
            onChange={(event) =>
              onUpdateVoicePreference(
                "silenceDelayMs",
                Number(event.target.value)
              )
            }
          />
        </label>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={voicePreferences.autoListenEnabled}
            onChange={(event) =>
              onUpdateVoicePreference("autoListenEnabled", event.target.checked)
            }
          />
          <span>Resume listening after replies</span>
        </label>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={voicePreferences.bargeInEnabled}
            onChange={(event) =>
              onUpdateVoicePreference("bargeInEnabled", event.target.checked)
            }
          />
          <span>Interrupt Nova by speaking (best with headphones)</span>
        </label>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={autoDetectLanguage}
            onChange={(event) => onToggleAutoDetectLanguage(event.target.checked)}
          />
          <span>Auto-detect reply language</span>
        </label>
        <p className="settings-note">
          Clear Malayalam or Hindi scripts are detected; otherwise NOVA follows the selected language. Turn this off to always use the selected language for replies and speech.
        </p>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={webSearchEnabled}
            onChange={(event) => onToggleWebSearch(event.target.checked)}
          />
          <span>Use live web search for answers</span>
        </label>
        <p className="settings-note">
          Search uses the optional server-side Tavily key. Search results appear as links.
        </p>
        {voicePreferencesError && (
          <p className="settings-error" role="alert">
            {voicePreferencesError}
          </p>
        )}
      </div>
    </details>
  );
}
