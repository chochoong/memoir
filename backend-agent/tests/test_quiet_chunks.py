"""
주변 소리가 턴을 붙잡지 않는다 (12-02 운영 시험 「민감도가 높아 주변 소리도 들어간다」)

이번 턴의 말씀보다 훨씬 작은 조각(SPEECH_QUIET_RATIO)은 무음 3초(T1)를 다시 세게 하지 않는다.
소리는 버리지 않고 전사에 넣는다.

    python -m pytest tests/test_quiet_chunks.py -q
"""

from __future__ import annotations

import asyncio
import math
import struct

import pytest

from app.session import audio as audiolib
from app.session.controller import SessionController
from app.session.machine import State

PCM = "audio/pcm;rate=16000"


def tone(amp: float, ms: int = 100) -> bytes:
    n = 16 * ms
    return struct.pack(f"<{n}h", *(int(amp * 32767 * math.sin(2 * math.pi * 220 * i / 16000)) for i in range(n)))


def test_level_of_pcm16():
    assert audiolib.pcm16_level(b"") == 0.0
    assert audiolib.pcm16_level(bytes(3200)) == 0.0
    assert abs(audiolib.pcm16_level(tone(0.5)) - 0.5 / math.sqrt(2)) < 0.01      # 사인파 RMS = 진폭/√2
    assert audiolib.pcm16_level(tone(0.5) + b"\x01") == audiolib.pcm16_level(tone(0.5))   # 반 토막 표본은 버린다


async def _run(chunks_after_speech, *, ratio=None, monkeypatch=None, speech_amp=0.3, seconds=1.2):
    """말씀 한 조각 뒤, 0.1초마다 chunks_after_speech 크기의 소리를 보낸다. 턴이 넘어가면 멈춘다."""
    heard = []

    async def stt(audio, mime, hint):
        heard.append(len(audio))
        return "어릴 적 이야기"

    if ratio is not None:
        monkeypatch.setenv("SPEECH_QUIET_RATIO", str(ratio))
    ctl = SessionController(user_id="t", title="시험", pace="fast", stt_fn=stt)
    ctl.timers.t1_seconds = 0.3
    await ctl.start("씨앗")
    await ctl.tts_done()
    await ctl.audio_chunk(tone(speech_amp), PCM)
    t, sent = 0.0, 0
    while t < seconds and ctl.machine.state is State.LISTENING:
        await asyncio.sleep(0.1); t += 0.1
        if ctl.machine.state is not State.LISTENING:
            break
        await ctl.audio_chunk(tone(chunks_after_speech), PCM)
        sent += 1
    during = (ctl.machine.turn, list(heard))   # 소리를 보내는 동안의 상태
    await asyncio.sleep(0.4)
    return ctl, during, sent


def test_quiet_background_does_not_hold_the_turn(monkeypatch):
    monkeypatch.delenv("SPEECH_QUIET_RATIO", raising=False)
    ctl, (turn, heard), sent = asyncio.run(_run(0.01))    # 말씀(0.3)의 1/30 — TV 잔소리 정도
    assert turn == 1, "주변 소리가 계속 와도 무음 3초가 지나 턴이 넘어간다"
    assert ctl.fragments[-1]["answer"] == "어릴 적 이야기"
    assert heard and heard[0] > len(tone(0.3)), "작은 소리도 버리지 않고 전사에 넣는다"
    assert sent < 8


def test_ratio_zero_keeps_the_old_behaviour(monkeypatch):
    ctl, (turn, heard), sent = asyncio.run(_run(0.01, ratio=0, monkeypatch=monkeypatch))
    assert turn == 0 and not heard and sent >= 11, "예전처럼 조각마다 T1 을 다시 센다 — 소리가 오는 동안 넘어가지 않는다"


def test_continuing_speech_keeps_the_turn_open(monkeypatch):
    monkeypatch.delenv("SPEECH_QUIET_RATIO", raising=False)
    ctl, (turn, heard), _ = asyncio.run(_run(0.1))        # 말씀의 1/3 — 작게 이어 말씀하심
    assert turn == 0 and not heard, "작아도 말씀 크기 범위면 계속 듣는다"


def test_quiet_chunk_restarts_t1_when_it_is_not_running(monkeypatch):
    monkeypatch.delenv("SPEECH_QUIET_RATIO", raising=False)

    async def main():
        async def stt(audio, mime, hint):
            return "말씀"
        ctl = SessionController(user_id="t", title="시험", pace="fast", stt_fn=stt)
        ctl.timers.t1_seconds = 0.2
        await ctl.start("씨앗")
        await ctl.tts_done()
        await ctl.audio_chunk(tone(0.3), PCM)
        ctl.timers.cancel_t1()                             # 예: 빈 전사 뒤 T1 을 걸지 않은 상태
        await ctl.audio_chunk(tone(0.005), PCM)            # 작은 소리라도 T1 을 다시 건다 — 소리가 묶여 남지 않게
        assert ctl.timers.t1_running()
        await asyncio.sleep(0.5)
        return ctl

    assert asyncio.run(main()).machine.turn == 1


def test_non_pcm_chunks_are_counted_as_before(monkeypatch):
    monkeypatch.delenv("SPEECH_QUIET_RATIO", raising=False)
    ctl = SessionController(user_id="t", title="시험", pace="fast")
    assert ctl._quiet(bytes(64), "audio/wav") is False and ctl._chunks == 0
