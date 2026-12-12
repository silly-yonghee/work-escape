# Korean Writing Master v1.0.0
한국어 창작 및 실무 집필용 독립 Agent Skill. 외부 API나 실행 스크립트 없이 Markdown 지침으로 작동한다.

## 설치 (macOS/Linux)
ZIP을 풀고 터미널에서 압축을 푼 폴더의 상위 디렉터리로 이동한다.

Claude Code: `mkdir -p ~/.claude/skills && cp -R korean-writing-master ~/.claude/skills/`

Codex: `mkdir -p ~/.agents/skills && cp -R korean-writing-master ~/.agents/skills/`

이미 같은 이름의 스킬이 있다면 백업한 후 설치한다. 필요하면 앱 또는 세션을 다시 시작한다.
Claude Code에서 `/korean-writing-master`, Codex에서 `$korean-writing-master`로 호출하거나 자연어로 요청한다. 프로젝트 전용 설치는 각각 `.claude/skills/`, `.agents/skills/`를 사용한다.

## 사용 예시
- 첨부한 글 5편에서 내 문체를 분석하고 프로필을 만들어 줘.
- 이 활동 기록으로 복지관이야기 게시글을 작성해 줘. 없는 사실은 추가하지 마.
- 이 에세이를 내 문체를 유지한 채 문장 수준으로 퇴고해 줘.
- 소설 초고를 비평해 줘. 직접 고쳐 쓰지는 마.

## 맞춤화
assets/voice-profile.md를 복사해 별도 프로젝트에 보관하고 원고와 함께 제공한다. 실제 기관 원고와 검증된 스타일 프로필은 이 배포본에 포함하지 않았다. 민감한 원고는 공개 저장소에 올리지 않는다.

## 참고 및 출처
기능 설계에 참고한 공개 프로젝트: https://github.com/xianzl/novel-style-skills (문체 분석), https://github.com/haowjy/creative-writing-skills (작업 모드), https://github.com/Calliope-Editor/writing-skills (비평과 편집 분리). 파일 본문은 독자적으로 작성했으며 해당 저장소의 코드나 문구를 복제하지 않았다. 공개 재배포 라이선스는 사용자가 결정할 사항으로 남겨 두었다.
표준: https://agentskills.io/specification

## 검증 범위
패키지 구조와 참조 파일 존재 여부를 점검했다. 실제 Claude Code/Codex 설치 및 글쓰기 성능 검증은 아직 수행하지 않았다. tests/cases.md로 평가할 수 있다.
