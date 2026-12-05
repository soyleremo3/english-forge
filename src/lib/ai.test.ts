import { APICallError } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateText = vi.fn();

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return { ...actual, generateText: (...args: unknown[]) => generateText(...args) };
});
vi.mock("@ai-sdk/google", () => ({ google: (name: string) => ({ modelId: name }) }));

const { AiQuotaError, AiUnavailableError, chainReason, classifyAiError, generateStructured, getModelChain } = await import("./ai");

const schema = z.object({ word: z.string() });

function quotaError() {
  return new APICallError({
    message: "Resource has been exhausted",
    url: "https://example.test",
    requestBodyValues: {},
    statusCode: 429,
    responseBody: '{"error":{"status":"RESOURCE_EXHAUSTED"}}',
  });
}

describe("getModelChain", () => {
  it("virgülle ayrılmış listeyi sırasıyla döner", () => {
    expect(getModelChain(" lite , flash ,")).toEqual(["lite", "flash"]);
  });

  it("boşsa hata verir", () => {
    expect(() => getModelChain("")).toThrow(AiUnavailableError);
  });
});

describe("generateStructured", () => {
  beforeEach(() => {
    generateText.mockReset();
  });

  it("ilk model başarılıysa onu kullanır", async () => {
    generateText.mockResolvedValueOnce({ output: { word: "go" } });
    const res = await generateStructured({ schema, system: "s", prompt: "p", models: ["lite", "flash"] });
    expect(res).toEqual({ data: { word: "go" }, model: "lite" });
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("kota ya da hata durumunda sıradaki modele geçer", async () => {
    const attempts: unknown[] = [];
    generateText
      .mockRejectedValueOnce(quotaError())
      .mockResolvedValueOnce({ output: { word: "run" } });
    const res = await generateStructured({
      schema,
      system: "s",
      prompt: "p",
      models: ["lite", "flash"],
      onAttempt: (a) => {
        attempts.push(a);
      },
    });
    expect(res.model).toBe("flash");
    expect(attempts).toEqual([
      { model: "lite", ok: false, reason: "quota", statusCode: 429 },
      { model: "flash", ok: true },
    ]);
  });

  it("503 yoğunluk hatasında aynı modeli yeniden dener", async () => {
    const busy = new APICallError({
      message: "high demand",
      url: "https://example.test",
      requestBodyValues: {},
      statusCode: 503,
    });
    generateText
      .mockImplementationOnce(async () => {
        throw busy;
      })
      .mockResolvedValueOnce({ output: { word: "ok" } });
    const res = await generateStructured({
      schema,
      system: "s",
      prompt: "p",
      models: ["lite", "flash"],
      retryDelaysMs: [0],
    });
    expect(res.model).toBe("lite");
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("yoğunluk sürerse denemeler bitince sıradaki modele geçer", async () => {
    const attempts: unknown[] = [];
    generateText
      .mockImplementationOnce(async () => {
        throw new APICallError({ message: "x", url: "u", requestBodyValues: {}, statusCode: 503 });
      })
      .mockImplementationOnce(async () => {
        throw new APICallError({ message: "x", url: "u", requestBodyValues: {}, statusCode: 503 });
      })
      .mockResolvedValueOnce({ output: { word: "ok" } });
    const res = await generateStructured({
      schema,
      system: "s",
      prompt: "p",
      models: ["lite", "flash"],
      retryDelaysMs: [0],
      onAttempt: (a) => {
        attempts.push(a);
      },
    });
    expect(res.model).toBe("flash");
    expect(attempts[0]).toEqual({ model: "lite", ok: false, reason: "busy", statusCode: 503 });
  });

  it("şemaya uymayan çıktıyı kabul etmez (sebep: bozuk cevap)", async () => {
    generateText.mockResolvedValue({ output: { word: 42 } });
    const error = await generateStructured({ schema, system: "s", prompt: "p", models: ["lite"] }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiUnavailableError);
    expect((error as InstanceType<typeof AiUnavailableError>).reason).toBe("invalid_output");
  });

  it("geçersiz anahtar / bulunamayan model: sebep 'config', HTTP kodu bildirilir", async () => {
    const attempts: unknown[] = [];
    generateText.mockImplementation(async () => {
      throw new APICallError({ message: "API key not valid", url: "u", requestBodyValues: {}, statusCode: 400 });
    });
    const error = await generateStructured({
      schema,
      system: "s",
      prompt: "p",
      models: ["lite", "flash"],
      onAttempt: (a) => void attempts.push(a),
    }).catch((e: unknown) => e);
    expect((error as InstanceType<typeof AiUnavailableError>).reason).toBe("config");
    expect(attempts).toEqual([
      { model: "lite", ok: false, reason: "config", statusCode: 400 },
      { model: "flash", ok: false, reason: "config", statusCode: 400 },
    ]);
  });

  it("bütün modellerin kotası dolunca AiQuotaError fırlatır", async () => {
    generateText.mockImplementation(async () => {
      throw quotaError();
    });
    await expect(
      generateStructured({ schema, system: "s", prompt: "p", models: ["lite", "flash"] }),
    ).rejects.toBeInstanceOf(AiQuotaError);
  });

  it("kota dışı hatalar karışıksa AiUnavailableError fırlatır", async () => {
    generateText.mockRejectedValueOnce(quotaError()).mockRejectedValueOnce(new Error("boom"));
    await expect(
      generateStructured({ schema, system: "s", prompt: "p", models: ["lite", "flash"] }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it("20 sn zaman aşımı sinyali ve maxRetries 0 ile çağırır", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    generateText.mockResolvedValueOnce({ output: { word: "x" } });
    await generateStructured({ schema, system: "s", prompt: "p", models: ["lite"] });
    expect(spy).toHaveBeenCalledWith(20_000);
    expect(generateText.mock.calls[0][0]).toMatchObject({ maxRetries: 0 });
    spy.mockRestore();
  });
});

describe("generateStructured: sahte mod (testler Gemini kotası harcamaz)", () => {
  beforeEach(() => {
    generateText.mockReset();
  });

  it("mock verilince ağ çağrısı yapmaz, şemayla doğrular ve tek 'mock' denemesi bildirir", async () => {
    const attempts: unknown[] = [];
    const res = await generateStructured({
      schema,
      system: "s",
      prompt: "p",
      models: ["lite"],
      mock: () => ({ word: "ok" }),
      onAttempt: (a) => {
        attempts.push(a);
      },
    });
    expect(res).toEqual({ data: { word: "ok" }, model: "mock" });
    expect(generateText).not.toHaveBeenCalled();
    expect(attempts).toEqual([{ model: "mock", ok: true }]);
  });

  it("geçersiz sahte cevap ya da hata: başarısız deneme + AiUnavailableError", async () => {
    const attempts: unknown[] = [];
    await expect(
      generateStructured({ schema, system: "s", prompt: "p", mock: () => ({ nope: 1 }), onAttempt: (a) => void attempts.push(a) }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    await expect(
      generateStructured({
        schema,
        system: "s",
        prompt: "p",
        mock: () => {
          throw new AiQuotaError();
        },
        onAttempt: (a) => void attempts.push(a),
      }),
    ).rejects.toBeInstanceOf(AiQuotaError);
    expect(attempts).toEqual([
      { model: "mock", ok: false, reason: "error" },
      { model: "mock", ok: false, reason: "quota" },
    ]);
    expect(generateText).not.toHaveBeenCalled();
  });
});

describe("classifyAiError (SPEC 7.1 sebepleri)", () => {
  const api = (statusCode: number, responseBody?: string) =>
    new APICallError({ message: "x", url: "u", requestBodyValues: {}, statusCode, responseBody });

  it("HTTP kodlarını sebebe çevirir", () => {
    expect(classifyAiError(api(429))).toBe("quota");
    expect(classifyAiError(api(400, '{"error":{"status":"RESOURCE_EXHAUSTED"}}'))).toBe("quota");
    expect(classifyAiError(api(503))).toBe("busy");
    expect(classifyAiError(api(500))).toBe("busy");
    expect(classifyAiError(api(400))).toBe("config");
    expect(classifyAiError(api(403))).toBe("config");
    expect(classifyAiError(api(404))).toBe("config");
  });

  it("zaman aşımı, bağlantı ve bozuk çıktı", () => {
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    expect(classifyAiError(timeout)).toBe("timeout");
    expect(classifyAiError(new TypeError("fetch failed", { cause: Object.assign(new Error("x"), { code: "ECONNRESET" }) }))).toBe(
      "network",
    );
    expect(classifyAiError(Object.assign(new Error("getaddrinfo ENOTFOUND generativelanguage.googleapis.com")))).toBe("network");
    const noObject = new Error("No object generated");
    noObject.name = "AI_NoObjectGeneratedError";
    expect(classifyAiError(noObject)).toBe("invalid_output");
    expect(classifyAiError(new Error("boom"))).toBe("error");
  });
});

describe("chainReason: zincirden tek kullanıcı sebebi", () => {
  it("bütün denemeler kota ise kota", () => {
    expect(chainReason(["quota", "quota"])).toBe("quota");
  });

  it("karışıksa öncelik: bağlantı > ayar > zaman aşımı > yoğun > bozuk cevap > diğer", () => {
    expect(chainReason(["quota", "busy"])).toBe("busy");
    expect(chainReason(["timeout", "network"])).toBe("network");
    expect(chainReason(["busy", "config"])).toBe("config");
    expect(chainReason(["busy", "timeout"])).toBe("timeout");
    expect(chainReason(["invalid_output", "busy"])).toBe("busy");
    expect(chainReason(["error", "invalid_output"])).toBe("invalid_output");
    expect(chainReason(["quota", "error"])).toBe("error");
    expect(chainReason([])).toBe("error");
  });
});
