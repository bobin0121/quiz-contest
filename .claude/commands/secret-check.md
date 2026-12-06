---
description: 커밋 전에 스테이지된 변경에 .env 파일이나 키가 섞였는지 개수만 센다
---
<!-- 2026-12-07 01:21 KST -->

커밋 전 검사를 한다(`CLAUDE.md` 6절). 값은 절대 출력하지 않고 개수만 본다.

1. 아래 명령을 그대로 실행한다.

```bash
echo "스테이지된 .env 파일 수(.env.example 제외): $(git diff --cached --name-only | grep -E '(^|/)\.env' | grep -cvE '(^|/)\.env\.example$')"
echo "키처럼 생긴 줄 수: $(git diff --cached | grep -cE 'sk-or-v1-[0-9a-f]{20,}|sb_secret_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}')"
```

   - `.env.example`은 변수 이름만 적은 예시 파일이라 세지 않는다(`.gitignore`의 `!.env.example`). 그 밖의 `.env`로 시작하는 파일은 모두 센다.

2. 결과를 알린다.
   - 둘 다 0이면 「커밋 전 검사: .env 0개, 키 0줄」이라고 알린다.
   - 하나라도 1 이상이면 커밋하지 말고 사용자에게 알린다. 어느 파일인지 찾을 때도 파일 이름만 보이고(`git diff --cached --name-only`), 줄의 내용은 출력하지 않는다.
3. 스테이지된 것이 없으면 「스테이지된 변경이 없음」이라고 알린다.
