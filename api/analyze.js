// 이 파일은 Vercel에서 자동으로 "서버 함수"로 실행됩니다.
// 학생 브라우저는 이 함수를 부르고, 이 함수만 비밀 API 키로 Claude에 요청합니다.
// (키는 코드에 적지 않고 Vercel 환경변수 ANTHROPIC_API_KEY 에 넣습니다.)

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST 요청만 허용됩니다." });
    return;
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    res.status(500).json({ error: "서버에 API 키가 설정되지 않았어요. Vercel 환경변수 ANTHROPIC_API_KEY를 확인하세요." });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === "string") body = JSON.parse(body);
    const { content, system } = body || {};

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 2000,
        system: system,
        messages: [{ role: "user", content: content }],
        // 도구 호출을 강제 → 응답이 '항상 유효한 JSON'이 되도록 API가 보장 (파싱 에러 원천 차단)
        tools: [{
          name: "deliver",
          description: "분석 결과를 전달한다. system 프롬프트가 지정한 키 구조 그대로 채운다.",
          input_schema: { type: "object", additionalProperties: true }
        }],
        tool_choice: { type: "tool", name: "deliver" }
      })
    });

    const data = await r.json();

    if (!r.ok) {
      const msg = (data && data.error && data.error.message) || "Claude 요청 실패";
      res.status(r.status).json({ error: msg });
      return;
    }

    // tool_use.input 은 API가 유효한 JSON으로 보장 → 그대로 문자열화해 돌려줌
    const blocks = data.content || [];
    const tool = blocks.find(b => b.type === "tool_use");
    let text;
    if (tool && tool.input != null) {
      text = JSON.stringify(tool.input);
    } else {
      // 이례적으로 도구를 안 쓰면 기존 방식(텍스트)으로 폴백
      text = blocks.filter(b => b.type === "text").map(b => b.text).join("\n");
    }

    res.status(200).json({ text });
  } catch (e) {
    res.status(500).json({ error: e.message || "알 수 없는 서버 오류" });
  }
};
