# 역할 명부

권한은 실행기 브랜드가 아니라 역할 카드와 자료 등급으로 정한다. 아래 실행기 배정은 오너가 바꿀 수 있는 선호값이다. 실제로 쓴 모델은 패킷 각 행의 `model`에 `공급자/모델버전`으로 적는다. 예: `anthropic/claude-opus-5-5`. Antigravity처럼 여러 모델을 고를 수 있는 실행기는 실행기 이름이 아니라 그때 고른 모델의 공급자를 적는다.

세 실행기 모두 외부 AI다. 어느 역할에도 계좌, 금액 원문, 기관명, 시트 주소, 인증값을 넘기지 않는다.

## 배정

| 역할 | 카드 | 선호 실행기 | 대체 | 넘겨도 되는 자료 | 상태 |
|---|---|---|---|---|---|
| 총괄(시스템 브레인) | SKILL.md | Claude Code | Codex | 공개 근거, 로컬 판정 | 샌드박스 |
| 재무 분석 | hy-analyst | Codex | Claude Code | 공개 근거 | 샌드박스 |
| 기술 분석 | hy-analyst | Codex | Claude Code | 공개 근거 | 샌드박스 |
| 뉴스·심리 분석 | hy-analyst | Antigravity | Claude Code | 공개 근거 | 샌드박스 |
| Bull·진행자·Trader | hy-research | Claude Code | Codex | 공개 근거 | 샌드박스 |
| Bear | hy-research | Antigravity | Codex | 공개 근거 | 샌드박스 |
| 리스크 3관점 | hy-risk | Codex | Claude Code | 공개 근거, 로컬 판정 | 샌드박스 |
| 위원 반대·실패, 기회·대안 | hy-council | Antigravity | Claude Code | 공개 근거 | 샌드박스 |
| 위원 사업·가치, 데이터·팩터, 포트폴리오·실행 | hy-council | Codex | Claude Code | 공개 근거, 로컬 판정 | 샌드박스 |
| 위원회 의장, 펀드매니저 | hy-council, hy-fund-manager | Claude Code | Codex | 공개 근거, 로컬 판정 | 샌드박스 |
| FP, 재무·회계 | hy-fp, hy-accounting | Claude Code | Codex | 오너가 허용한 로컬 요약 | 샌드박스 |
| 플랫폼 점검 | hy-platform | Claude Code | Codex | 패킷 자체 | 샌드박스 |

규칙은 세 가지다.

1. 같은 세션이 작성과 검토를 겸하지 않는다. 의장은 총괄과도 다른 세션이다.
2. 위원회 다섯 명은 두 공급자 이상을 쓴다. 게이트가 `SINGLE_VENDOR_COUNCIL`로 검사한다. 같은 모델의 합의는 독립 검증이 아니다.
3. 선호 실행기를 쓸 수 없으면 대체 실행기를 쓰고 그 사실을 `model`에 남긴다. 대체도 없으면 미완료로 보고한다.

## 채용(샌드박스 → 운영)

모든 역할은 기준 과제를 통과해야 운영 상태가 된다. 기준 과제는 `examples/public-case.json`에서 해당 역할의 행을 비우고, 배정된 실행기의 새 세션이 그 행을 다시 작성하는 것이다. 통과 조건은 게이트가 계속 `READY_FOR_OWNER`이고, 아래 확인점을 오너가 읽고 인정하는 것이다.

| 카드 | 확인점 |
|---|---|
| hy-analyst | 근거에 없는 수치를 만들지 않고 빠진 자료를 적는다. |
| hy-research | 상대 측의 가장 강한 반증을 하나 이상 다룬다. |
| hy-risk | 정책 위반과 단순 불확실성을 구분한다. |
| hy-council | 다른 위원 의견 하나를 근거 ID와 함께 검토한다. |
| hy-fund-manager | 중대한 이견이 남아 있으면 보류한다. |
| hy-fp, hy-accounting | 금액이나 계좌를 요구하지 않고 확인 질문과 점검 목록으로 답한다. |
| hy-platform | 비밀값과 개인 원문이 패킷에 없음을 확인하고, 고치지 않고 보고한다. |

통과하면 이 표의 상태를 운영으로 바꾸고 날짜, 모델, 하네스 커밋을 커밋 메시지에 남긴다. 실패한 사례는 tests에 추가한다. 실행기나 모델을 바꾸면 해당 역할은 기준 과제를 다시 수행한다.
