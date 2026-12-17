# SkyPulse Hub — 위치 기반 기상 · 공공 데이터 적재 서비스

브라우저 Geolocation과 무키(Keyless) 공식/공개 API를 연동하여 **Python + SQLite 백엔드**에 데이터를 수집·적재하고, 프론트엔드와 REST API로 통신하는 풀스택 웹 애플리케이션입니다.

## 아키텍처 개요

- **백엔드 (`backend/`)**
  - `backend/db.py`: SQLite(`data/weather_hub.db`) 스키마 및 영속화 계층 (`locations`, `weather_snapshots`, `global_briefings`, `location_earthquakes`, `ingestion_logs`)
  - `backend/ingest.py`: API 키 없이 호출 가능한 공식/공개 API 수집 파이프라인 + 10분 주기 백그라운드 스케줄러 + 정적 스냅샷 내보내기(`data/static-snapshot.json`)
  - `backend/server.py`: `ThreadingHTTPServer` 기반 REST API (`/api/health`, `/api/dashboard`, `/api/ingest`, `/api/locations`, `/api/logs`, `/api/search`) 및 정적 파일 호스팅
- **프론트엔드 (`index.html`, `styles.css`, `app.js`)**
  - 백엔드 API와 통신해 DB 캐시/신규 적재 상태, 저장 지역 빠른 전환, 대기질(PM2.5/PM10/AQI), 지진·환율·공휴일 브리핑, DB 스냅샷 이력 및 수집 로그 표시
  - 백엔드 미실행 정적 환경(GitHub Pages 등)에서는 사전 적재된 `data/static-snapshot.json` 스냅샷으로 자동 폴백

## API 키 없이 연동된 데이터 소스

1. **Open-Meteo Weather API**: 현재 날씨, 24시간 예보, 7일 예보, 자외선, 강수량, 일출/일몰
2. **Open-Meteo Air Quality API**: 초미세먼지(PM2.5), 미세먼지(PM10), US AQI, 오존(O₃)
3. **USGS Earthquake Hazards Program**: 반경 500km 이내 지진 및 글로벌 M4.5+ 최근 지진
4. **Frankfurter (ECB 공식 기준 환율)**: 1 USD 기준 KRW, JPY, EUR 환율
5. **Nager.Date**: 위치 국가별 다가오는 공식 공휴일
6. **BigDataCloud Reverse Geocode**: 좌표 → 행정구역명 및 국가코드 변환

## 로컬 실행 방법

```powershell
# 1) 수동 배치 적재 (선택)
python backend/ingest.py

# 2) 백엔드 서버 실행 (초기 적재 + 10분 주기 자동 적재 + http://127.0.0.1:8000)
python backend/server.py
```

브라우저에서 `http://127.0.0.1:8000` 접속 시 백엔드 SQLite DB와 실시간 연동됩니다.
