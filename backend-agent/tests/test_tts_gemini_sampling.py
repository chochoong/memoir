"""Gemini 낭독 흔들림 줄이기 — GEMINI_TTS_TEMPERATURE · GEMINI_TTS_SEED (12-01)"""

from app.session import tts_gemini


def test_sampling_is_off_by_default(monkeypatch):
    monkeypatch.delenv("GEMINI_TTS_TEMPERATURE", raising=False)
    monkeypatch.delenv("GEMINI_TTS_SEED", raising=False)
    assert tts_gemini._sampling() == {}
    assert tts_gemini._config().temperature is None and tts_gemini._config().seed is None


def test_sampling_from_env(monkeypatch):
    monkeypatch.setenv("GEMINI_TTS_TEMPERATURE", "0.3")
    monkeypatch.setenv("GEMINI_TTS_SEED", "7")
    c = tts_gemini._config("Leda")
    assert c.temperature == 0.3 and c.seed == 7
    assert c.speech_config.voice_config.prebuilt_voice_config.voice_name == "Leda"
    monkeypatch.setenv("GEMINI_TTS_TEMPERATURE", "9")
    assert tts_gemini._sampling()["temperature"] == 2.0


def test_bad_values_fall_back_to_model_default(monkeypatch):
    monkeypatch.setenv("GEMINI_TTS_TEMPERATURE", "낮게")
    monkeypatch.setenv("GEMINI_TTS_SEED", "7")
    assert tts_gemini._sampling() == {}
