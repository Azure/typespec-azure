import { ok, strictEqual } from "assert";

import { describe, expect, it } from "vitest";

import { type SdkLroServiceMethod, UsageFlags } from "../../src/interfaces.js";
import { AzureCoreTester, createSdkContextForTester } from "../tester.js";

const Tester = AzureCoreTester.wrap(
  (code) => `
@service
namespace TestService;

alias ResourceOperations = global.Azure.Core.ResourceOperations<
  NoConditionalRequests & NoRepeatableRequests & NoClientRequestId
>;

@lroStatus
union LroStatus {
  @lroSucceeded succeeded: "succeeded",
  @lroFailed failed: "failed",
  @lroCanceled canceled: "canceled",
}

${code}
`,
);

const operation = `
model JobState extends PollingMetadataBase {
  jobId: string;

  status: LroStatus;

  @doc("Completion percentage")
  @encode(string)
  @encodedName("application/json", "percent_complete")
  @lroStatusMetadata
  percentComplete?: int32;

  @lroStatusMetadata
  details: Details;
  sibling: Sibling;
}

model PollingMetadataBase {
  @clientName("requestToken")
  @lroStatusMetadata
  request_token: string;
}

model Details {
  mode: DetailMode;
}

enum DetailMode {
  fast,
  slow,
}

model Sibling {
  value: string;
}

@route("/jobs/{jobId}")
@get
op getJobStatus(
  @path jobId: string
): JobState;

@route("/jobs")
@pollingOperation(getJobStatus)
op start is Azure.Core.Foundations.LongRunningOperation<
  {},
  AcceptedResponse,
  {},
  {}
>;
`;

describe("LRO status metadata", () => {
  it("exposes exact typed status properties", async () => {
    const { program } = await Tester.compile(operation);
    const context = await createSdkContextForTester(
      program,
      {},
      { additionalDecorators: ["TypeSpec\\.@encode"] },
    );
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");

    const lro = method as SdkLroServiceMethod<any>;
    const pollingModel = lro.lroMetadata.pollingInfo.responseModel;
    const pollingProperties = [
      ...pollingModel.properties,
      ...(pollingModel.baseModel?.properties ?? []),
    ];
    const statusMetadata = lro.lroMetadata.statusMetadata;
    ok(statusMetadata);
    expect(statusMetadata.map((x) => x.property)).toEqual([
      pollingProperties.find((x) => x.name === "percentComplete"),
      pollingProperties.find((x) => x.name === "details"),
      pollingProperties.find((x) => x.name === "requestToken"),
    ]);
    for (const { property, propertySegments } of statusMetadata) {
      expect(propertySegments).toHaveLength(1);
      strictEqual(propertySegments[0], property);
      strictEqual(
        property,
        pollingProperties.find((candidate) => candidate.__raw === property.__raw),
      );
    }

    const percent = statusMetadata[0].property;
    strictEqual(percent.name, "percentComplete");
    strictEqual(percent.serializationOptions.json?.name, "percent_complete");
    strictEqual(percent.optional, true);
    strictEqual(percent.type.kind, "int32");
    expect(percent.decorators.map((x) => x.name)).toContain("TypeSpec.@encode");
    expect(statusMetadata.map((x) => x.propertySegments.map((p) => p.name))).toEqual([
      ["percentComplete"],
      ["details"],
      ["requestToken"],
    ]);
    expect(
      statusMetadata.map((x) => x.propertySegments.map((p) => p.serializationOptions.json?.name)),
    ).toEqual([["percent_complete"], ["details"], ["request_token"]]);
  });

  it("retains only the selected nested graph as output", async () => {
    const scopedOperation = operation.replace(
      "op getJobStatus",
      '@scope("!python")\nop getJobStatus',
    );
    const { program } = await Tester.compile(scopedOperation);
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const { program: undecoratedProgram } = await Tester.compile(
      scopedOperation.replaceAll(/ {2}@lroStatusMetadata(?:\([^)]*\))?\n/g, ""),
    );
    const undecoratedContext = await createSdkContextForTester(undecoratedProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    expect(context.sdkPackage.clients[0].methods.map((x) => x.name)).toEqual(["start"]);
    expect(undecoratedContext.sdkPackage.clients[0].methods.map((x) => x.name)).toEqual(["start"]);
    const details = context.sdkPackage.models.find((x) => x.name === "Details");
    const sibling = context.sdkPackage.models.find((x) => x.name === "Sibling");
    const detailMode = context.sdkPackage.enums.find((x) => x.name === "DetailMode");
    const undecoratedDetails = undecoratedContext.sdkPackage.models.find(
      (x) => x.name === "Details",
    );
    const undecoratedDetailMode = undecoratedContext.sdkPackage.enums.find(
      (x) => x.name === "DetailMode",
    );
    ok(details);
    ok(sibling);
    ok(detailMode);
    ok(undecoratedDetails);
    ok(undecoratedDetailMode);
    expect(details.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(detailMode.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(undecoratedDetails.usage & UsageFlags.Output).toBe(0);
    expect(undecoratedDetailMode.usage & UsageFlags.Output).toBe(0);
    expect(sibling.usage & UsageFlags.Output).toBe(0);
  });

  it("preserves direct-then-inherited metadata order when two LROs share a monitor", async () => {
    const { program } = await Tester.compile(`
model JobTimestamps {
  @lroStatusMetadata
  createdDateTime: utcDateTime;
  @lroStatusMetadata
  lastUpdatedDateTime: utcDateTime;
  @lroStatusMetadata
  expirationDateTime: utcDateTime;
}

model JobStatistics {
  succeeded: int32;
  failed: int32;
}

model JobItemError {
  code: string;
  target: string;
}

model StatusMonitor extends JobTimestamps {
  status: LroStatus;
  @lroStatusMetadata
  jobId: string;
  @lroStatusMetadata
  displayName: string;
  @lroStatusMetadata
  statistics?: JobStatistics;
  @lroStatusMetadata
  errors?: JobItemError[];
  @lroErrorResult
  error?: Foundations.Error;
  @lroResult
  result?: JobResult;
}

model JobResult { documents: string[]; }

alias JobAcceptedResponse = Foundations.AcceptedResponse<StatusMonitor> & {
  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<StatusMonitor>;
};

@route("/jobs:first")
@post
op first(): JobAcceptedResponse;

@route("/jobs:second")
@post
op second(): JobAcceptedResponse;
`);
    const context = await createSdkContextForTester(program);
    expect(context.diagnostics).toHaveLength(0);
    const methods = context.sdkPackage.clients[0].methods;
    expect(methods.map((x) => x.name)).toEqual(["first", "second"]);
    for (const method of methods) {
      strictEqual(method.kind, "lro");
      expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
        "jobId",
        "displayName",
        "statistics",
        "errors",
        "createdDateTime",
        "lastUpdatedDateTime",
        "expirationDateTime",
      ]);
    }
    const [first, second] = methods;
    strictEqual(first.kind, "lro");
    strictEqual(second.kind, "lro");
    for (let index = 0; index < first.lroMetadata.statusMetadata!.length; index++) {
      strictEqual(
        first.lroMetadata.statusMetadata![index].property,
        second.lroMetadata.statusMetadata![index].property,
      );
    }
  });

  it.each(["failed", "canceled"])(
    "retains auxiliary errors independently of the %s terminal state and logical result",
    async (terminalState) => {
      const { program } = await Tester.compile(`
@lroStatus
union JobStatus {
  Running: "Running",
  @lroSucceeded Succeeded: "Succeeded",
  @lroFailed failed: "failed",
  @lroCanceled canceled: "canceled",
}

model JobItemError {
  code: string;
  message: string;
  target: string;
}

model StatusMonitor {
  status: JobStatus;
  @lroStatusMetadata
  errors?: JobItemError[];
  @lroErrorResult
  error?: Foundations.Error;
  @lroResult
  result?: JobResult;
}

model JobResult { value: string; }

@route("/jobs")
@post
op start(): Foundations.AcceptedResponse & {
  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<StatusMonitor>;
};
`);
      const context = await createSdkContextForTester(program);
      expect(context.diagnostics).toHaveLength(0);
      const method = context.sdkPackage.clients[0].methods[0];
      strictEqual(method.kind, "lro");
      const metadata = method.lroMetadata.statusMetadata;
      ok(metadata);
      expect(metadata.map((x) => x.property.name)).toEqual(["errors"]);
      const property = metadata[0].property;
      strictEqual(property.optional, true);
      strictEqual(property.type.kind, "array");
      const errorModel = context.sdkPackage.models.find((x) => x.name === "JobItemError");
      ok(errorModel);
      strictEqual(property.type.valueType, errorModel);
      expect(errorModel.usage & UsageFlags.Output).toBe(UsageFlags.Output);
      const termination = method.lroMetadata.pollingInfo.terminationStatus;
      strictEqual(termination.kind, "model-property");
      expect(termination[terminalState === "failed" ? "failedState" : "canceledState"]).toContain(
        terminalState,
      );
    },
  );

  it("honors scoped inclusion and negation", async () => {
    const { program } = await Tester.compile(
      operation
        .replace(
          "@lroStatusMetadata\n  request_token",
          '@lroStatusMetadata("python")\n  request_token',
        )
        .replace(
          "@lroStatusMetadata\n  percentComplete",
          '@lroStatusMetadata("!python")\n  percentComplete',
        ),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "details",
      "requestToken",
    ]);
  });

  it("retains selected output graphs when convenience generation is disabled", async () => {
    const { program } = await Tester.compile(
      operation
        .replace("op getJobStatus", '@scope("!java")\nop getJobStatus')
        .replace("op start is", '@convenientAPI(false, "java")\nop start is'),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-java",
    });
    expect(context.diagnostics).toHaveLength(0);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "percentComplete",
      "details",
      "requestToken",
    ]);
    const details = context.sdkPackage.models.find((x) => x.name === "Details");
    const detailMode = context.sdkPackage.enums.find((x) => x.name === "DetailMode");
    ok(details);
    ok(detailMode);
    expect(details.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(detailMode.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(context.sdkPackage.models.map((x) => x.name)).not.toContain("Sibling");
  });

  it("excludes scoped-out polling properties and their type graphs", async () => {
    const { program } = await Tester.compile(
      operation.replace(
        "@lroStatusMetadata\n  details",
        '@scope("!python")\n  @lroStatusMetadata\n  details',
      ),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    expect(
      method.lroMetadata.pollingInfo.responseModel.properties.map((x) => x.name),
    ).not.toContain("details");
    expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).not.toContain("details");
    expect(context.sdkPackage.models.find((x) => x.name === "Details")).toBeUndefined();
    expect(context.sdkPackage.enums.find((x) => x.name === "DetailMode")).toBeUndefined();
  });

  it("excludes lifecycle-invisible polling properties and their type graphs", async () => {
    const { program } = await Tester.compile(
      operation.replace(
        "@lroStatusMetadata\n  details",
        "@invisible(Lifecycle)\n  @lroStatusMetadata\n  details",
      ),
    );
    const context = await createSdkContextForTester(program);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    expect(
      method.lroMetadata.pollingInfo.responseModel.properties.map((x) => x.name),
    ).not.toContain("details");
    expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).not.toContain("details");
    expect(context.sdkPackage.models.find((x) => x.name === "Details")).toBeUndefined();
    expect(context.sdkPackage.enums.find((x) => x.name === "DetailMode")).toBeUndefined();
  });

  it("preserves internal access for internal operations", async () => {
    const { program } = await Tester.compile(
      operation
        .replace("op getJobStatus", "@access(Access.internal)\nop getJobStatus")
        .replace('@route("/jobs")', '@access(Access.internal)\n@route("/jobs")'),
    );
    const context = await createSdkContextForTester(program);
    const details = context.sdkPackage.models.find((x) => x.name === "Details");
    ok(details);
    strictEqual(details.access, "internal");
    expect(context.diagnostics.map((x) => x.code)).not.toContain(
      "@azure-tools/typespec-client-generator-core/lro-status-metadata-internal-conflict",
    );
  });

  it("preserves a selected property's scoped internal access through its graph", async () => {
    const { program } = await Tester.compile(
      operation.replace(
        "@lroStatusMetadata\n  details",
        '@access(Access.internal, "python")\n  @lroStatusMetadata\n  details',
      ),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    const details = context.sdkPackage.models.find((x) => x.name === "Details");
    const detailMode = context.sdkPackage.enums.find((x) => x.name === "DetailMode");
    ok(method);
    ok(details);
    ok(detailMode);
    strictEqual(method.kind, "lro");
    const metadata = method.lroMetadata.statusMetadata?.find((x) => x.property.name === "details");
    ok(metadata);
    strictEqual(metadata.property.type, details);
    strictEqual(details.access, "internal");
    strictEqual(detailMode.access, "internal");
    expect(context.diagnostics.map((x) => x.code)).toContain(
      "@azure-tools/typespec-client-generator-core/conflict-access-override",
    );
  });

  it("uses the retained polling property after hierarchy rebasing", async () => {
    const { program } = await Tester.compile(
      operation
        .replace(
          "@lroStatusMetadata\n  details",
          '@clientName("metadataDetails")\n  @lroStatusMetadata\n  details',
        )
        .replace(
          `model JobState extends PollingMetadataBase {`,
          `model RebasedDetails {
  replacement: string;
}

model NewJobState {
  @clientName("rebasedDetails")
  @encodedName("application/json", "rebased_details")
  details: RebasedDetails;
}

@Azure.ClientGenerator.Core.Legacy.hierarchyBuilding(NewJobState)
model JobState extends PollingMetadataBase {`,
        ),
    );
    const context = await createSdkContextForTester(program);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    const rebasedDetails = context.sdkPackage.models.find((x) => x.name === "RebasedDetails");
    ok(method);
    ok(rebasedDetails);
    strictEqual(method.kind, "lro");
    const metadata = method.lroMetadata.statusMetadata?.find(
      (x) => x.property.name === "rebasedDetails",
    );
    ok(metadata);
    expect(
      metadata.property ===
        method.lroMetadata.pollingInfo.responseModel.baseModel?.properties.find(
          (x) => x.name === "rebasedDetails",
        ),
    ).toBe(true);
    strictEqual(metadata.property.type, rebasedDetails);
    expect(metadata.propertySegments).toHaveLength(1);
    strictEqual(metadata.propertySegments[0], metadata.property);
    expect(metadata.propertySegments.map((p) => p.name)).toEqual(["rebasedDetails"]);
    expect(metadata.propertySegments.map((p) => p.serializationOptions.json?.name)).toEqual([
      "rebased_details",
    ]);
    strictEqual(metadata.property.serializationOptions.json?.name, "rebased_details");
    expect(rebasedDetails.usage & UsageFlags.Output).toBe(UsageFlags.Output);
  });

  it("promotes a selected graph lifted from a removed base", async () => {
    const { program } = await Tester.compile(`
model LiftedDetails {
  mode: LiftedMode;
}

enum LiftedMode {
  fast,
  slow,
}

model RemovedBase {
  @clientName("metadataDetails")
  @lroStatusMetadata
  details: LiftedDetails;
}

model NewBase {}

@Azure.ClientGenerator.Core.Legacy.hierarchyBuilding(NewBase)
model StatusMonitor extends RemovedBase {
  status: LroStatus;
}

@route("/jobs")
op start(): {
  @statusCode _: 202;

  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<StatusMonitor>;
};
`);
    const context = await createSdkContextForTester(program);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    const details = context.sdkPackage.models.find((x) => x.name === "LiftedDetails");
    const mode = context.sdkPackage.enums.find((x) => x.name === "LiftedMode");
    ok(method);
    ok(details);
    ok(mode);
    strictEqual(method.kind, "lro");
    const metadata = method.lroMetadata.statusMetadata?.find(
      (x) => x.property.name === "metadataDetails",
    );
    ok(metadata);
    strictEqual(metadata.property.type, details);
    strictEqual(metadata.property.serializationOptions.json?.name, "details");
    expect(details.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(mode.usage & UsageFlags.Output).toBe(UsageFlags.Output);
  });

  it("applies scoped access to a selected graph lifted from a removed base", async () => {
    const { program } = await Tester.compile(`
@access(Access.public, "python")
model LiftedDetails {
  mode: LiftedMode;
}

enum LiftedMode {
  fast,
  slow,
}

model RemovedBase {
  @lroStatusMetadata
  details: LiftedDetails;
}

model NewBase {}

@Azure.ClientGenerator.Core.Legacy.hierarchyBuilding(NewBase)
model StatusMonitor extends RemovedBase {
  status: LroStatus;
}

@access(Access.internal)
@route("/jobs")
op start(): {
  @statusCode _: 202;

  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<StatusMonitor>;
};
`);
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const details = context.sdkPackage.models.find((x) => x.name === "LiftedDetails");
    const mode = context.sdkPackage.enums.find((x) => x.name === "LiftedMode");
    ok(details);
    ok(mode);
    strictEqual(details.access, "public");
    strictEqual(mode.access, "public");
  });

  it("keeps scoped usage authoritative", async () => {
    const { program } = await Tester.compile(
      operation.replace("model Details {", '@usage(Usage.input, "python")\nmodel Details {'),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const csharpContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const details = context.sdkPackage.models.find((x) => x.name === "Details");
    const csharpDetails = csharpContext.sdkPackage.models.find((x) => x.name === "Details");
    ok(details);
    ok(csharpDetails);
    expect(details.usage & UsageFlags.Input).toBe(UsageFlags.Input);
    expect(details.usage & UsageFlags.Output).toBe(UsageFlags.Output);
    expect(csharpDetails.usage & UsageFlags.Input).toBe(0);
  });

  it("uses standard client-name and access diagnostics", async () => {
    const invalidCases = [
      {
        code: operation.replace(
          "percentComplete?: int32;",
          '@clientName("details")\n  percentComplete?: int32;',
        ),
        diagnostic: "duplicate-client-name",
      },
      {
        code: operation.replace("model Details {", "@access(Access.internal)\nmodel Details {"),
        diagnostic: "conflict-access-override",
      },
    ];

    for (const testCase of invalidCases) {
      const [{ program }, compileDiagnostics] = await Tester.compileAndDiagnose(testCase.code);
      const context = await createSdkContextForTester(program);
      expect([...compileDiagnostics, ...context.diagnostics].map((x) => x.code)).toContain(
        `@azure-tools/typespec-client-generator-core/${testCase.diagnostic}`,
      );
    }
  });

  it("rejects structural LRO properties as status metadata", async () => {
    const invalidCases = [
      operation.replace("  status: LroStatus;", "  @lroStatusMetadata\n  status: LroStatus;"),
      operation.replace(
        "  @lroStatusMetadata\n  details: Details;",
        "  @lroResult\n  @lroStatusMetadata\n  details: Details;",
      ),
      operation.replace(
        "  @lroStatusMetadata\n  details: Details;",
        "  @lroErrorResult\n  @lroStatusMetadata\n  details: Details;",
      ),
      operation.replace(
        "  sibling: Sibling;",
        `  sibling: Sibling;

  @finalLocation
  @lroStatusMetadata
  finalLocation: ResourceLocation<Details>;`,
      ),
    ];

    for (const code of invalidCases) {
      const { program } = await Tester.compile(code);
      const context = await createSdkContextForTester(program);
      expect(
        context.diagnostics.filter(
          (x) =>
            x.code ===
            "@azure-tools/typespec-client-generator-core/lro-status-metadata-structural-property",
        ),
      ).toHaveLength(1);
    }
  });

  it("rejects an implicit polling monitor error property as status metadata", async () => {
    const { program } = await Tester.compile(`
model StatusMonitor {
  status: LroStatus;

  @lroErrorResult
  @lroStatusMetadata
  error: Foundations.Error;
}

@route("/jobs")
op start(): {
  @statusCode _: 202;

  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<StatusMonitor>;
};
`);
    const context = await createSdkContextForTester(program);
    expect(context.diagnostics.map((x) => x.code)).toContain(
      "@azure-tools/typespec-client-generator-core/lro-status-metadata-structural-property",
    );
  });

  it("ignores decorated properties that are not used by an LRO", async () => {
    const code = operation.replace(
      "model Sibling {",
      `model Other {
  @lroStatusMetadata
  value: string;
}

model Sibling {`,
    );
    const { program } = await Tester.compile(code);
    const context = await createSdkContextForTester(program);
    expect(context.diagnostics).toHaveLength(0);
    expect(context.sdkPackage.models.find((x) => x.name === "Other")).toBeUndefined();
  });

  it("applies a shared decorated property to every LRO monitor model that inherits it", async () => {
    const { program } = await Tester.compile(
      `${operation}

@resource("secondJobs")
model SecondJobState extends PollingMetadataBase {
  @key
  @visibility(Lifecycle.Read)
  jobId: string;

  status: LroStatus;
}

@route("/secondJobs/{jobId}")
@get
op getSecondJobStatus(@path jobId: string): SecondJobState;

@route("/jobs/second")
@pollingOperation(getSecondJobStatus)
op startSecond is Azure.Core.Foundations.LongRunningOperation<
  {},
  AcceptedResponse,
  {},
  {}
>;
`,
    );
    const context = await createSdkContextForTester(program);
    const start = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    const startSecond = context.sdkPackage.clients[0].methods.find((x) => x.name === "startSecond");
    ok(start);
    ok(startSecond);
    strictEqual(start.kind, "lro");
    strictEqual(startSecond.kind, "lro");
    expect(start.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "percentComplete",
      "details",
      "requestToken",
    ]);
    expect(startSecond.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "requestToken",
    ]);
    strictEqual(
      start.lroMetadata.statusMetadata?.[2].property,
      startSecond.lroMetadata.statusMetadata?.[0].property,
    );
  });

  it("ignores an overridden decorated base property", async () => {
    const { program } = await Tester.compile(
      operation.replace('@clientName("requestToken")', '@clientName("details")').replace(
        "model JobState extends PollingMetadataBase {",
        `model JobState extends PollingMetadataBase {
  request_token: string;`,
      ),
    );
    const context = await createSdkContextForTester(program);
    const start = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(start);
    strictEqual(start.kind, "lro");
    expect(start.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "percentComplete",
      "details",
    ]);
  });

  it("selects repeated scoped property decorators only once", async () => {
    const [{ program }, compileDiagnostics] = await Tester.compileAndDiagnose(
      operation.replace(
        "@lroStatusMetadata\n  request_token",
        '@lroStatusMetadata\n  @lroStatusMetadata("python")\n  request_token',
      ),
    );
    const pythonContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const csharpContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    expect(compileDiagnostics).toHaveLength(0);
    for (const context of [pythonContext, csharpContext]) {
      expect(context.diagnostics).toHaveLength(0);
      const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
      ok(method);
      strictEqual(method.kind, "lro");
      expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
        "percentComplete",
        "details",
        "requestToken",
      ]);
    }
  });

  it.each([
    { left: "python", right: "javascript", selected: ["python", "javascript"] },
    { left: "javascript", right: "python", selected: ["python", "javascript"] },
    {
      left: undefined,
      right: "python",
      selected: ["python", "javascript", "java", "csharp"],
    },
    {
      left: "python",
      right: undefined,
      selected: ["python", "javascript", "java", "csharp"],
    },
    { left: "!python", right: "java", selected: ["javascript", "java", "csharp"] },
    { left: "java", right: "!python", selected: ["javascript", "java", "csharp"] },
    {
      left: "!python",
      right: "python",
      selected: ["python", "javascript", "java", "csharp"],
    },
    {
      left: "python",
      right: "!python",
      selected: ["python", "javascript", "java", "csharp"],
    },
    { left: "python", right: "python", selected: ["python"] },
    {
      left: "python, javascript",
      right: "javascript, java",
      selected: ["python", "javascript", "java"],
    },
    {
      left: "python, javascript",
      right: "java, csharp",
      selected: ["python", "javascript", "java", "csharp"],
    },
    {
      left: "!(python, javascript)",
      right: "python,javascript",
      selected: ["python", "javascript", "java", "csharp"],
    },
    {
      left: "!python",
      right: "!java",
      selected: ["python", "javascript", "csharp"],
    },
    {
      left: "!python,python",
      right: "python",
      selected: ["python", "javascript", "java", "csharp"],
    },
  ])("uses standard scope precedence for $left + $right", async ({ left, right, selected }) => {
    const augment = (scope: string | undefined) =>
      `@@lroStatusMetadata(PollingMetadataBase.request_token${scope === undefined ? "" : `, ${JSON.stringify(scope)}`});`;
    const [{ program }, compileDiagnostics] = await Tester.compileAndDiagnose(
      operation.replace("@lroStatusMetadata\n  request_token", "request_token") +
        augment(left) +
        augment(right),
    );
    expect(compileDiagnostics).toHaveLength(0);
    for (const emitter of ["python", "javascript", "java", "csharp"]) {
      const context = await createSdkContextForTester(program, {
        emitterName: `@azure-tools/typespec-${emitter}`,
      });
      expect(context.diagnostics).toHaveLength(0);
      const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
      ok(method);
      strictEqual(method.kind, "lro");
      const properties = method.lroMetadata.statusMetadata?.map((x) => x.property.name);
      expect(properties).toEqual([
        "percentComplete",
        "details",
        ...(selected.includes(emitter) ? ["requestToken"] : []),
      ]);
    }
  });

  it("merges scoped augments with options bags and overlapping declarations", async () => {
    const [{ program }, diagnostics] = await Tester.compileAndDiagnose(
      operation.replace("@lroStatusMetadata\n  request_token", "request_token") +
        `
@@lroStatusMetadata(PollingMetadataBase.request_token, #{scope: "python"});
@@lroStatusMetadata(PollingMetadataBase.request_token, #{scope: "javascript"});
@@lroStatusMetadata(PollingMetadataBase.request_token, "javascript");
@@lroStatusMetadata(PollingMetadataBase.request_token, "java");
`,
    );
    expect(diagnostics).toHaveLength(0);
    for (const emitter of ["python", "javascript", "java"]) {
      const context = await createSdkContextForTester(program, {
        emitterName: `@azure-tools/typespec-${emitter}`,
      });
      expect(context.diagnostics).toHaveLength(0);
      const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
      ok(method);
      strictEqual(method.kind, "lro");
      expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
        "percentComplete",
        "details",
        "requestToken",
      ]);
    }
  });

  it("does not change undecorated LRO metadata", async () => {
    const { program } = await Tester.compile(
      operation.replaceAll(/ {2}@lroStatusMetadata(?:\([^)]*\))?\n/g, ""),
    );
    const context = await createSdkContextForTester(program);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    strictEqual(method.lroMetadata.statusMetadata, undefined);
  });

  it("preserves alternate types for the polling response body", async () => {
    const { program } = await Tester.compile(
      operation.replaceAll(/ {2}@lroStatusMetadata(?:\([^)]*\))?\n/g, "").replace(
        "model Details {",
        `model ClientJobState {
  jobId: string;
  status: LroStatus;
  percentComplete?: int32;
  details: Details;
  sibling: Sibling;
  request_token: string;
}

@@alternateType(JobState, ClientJobState, "python");

model Details {`,
      ),
    );
    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lro");
    strictEqual(method.lroMetadata.pollingStep.responseBody?.name, "ClientJobState");
  });

  it("does not duplicate native diagnostics for an undecorated LRO", async () => {
    const { program } = await Tester.compile(`
model Status {
  @lroStatus status: LroStatus;
}
@useFinalStateVia("original-uri")
@route("/jobs")
@post
op start(): {
  @pollingLocation
  @header("Operation-Location")
  location: ResourceLocation<Status>;
};
`);
    await createSdkContextForTester(program);
    expect(
      program.diagnostics.filter(
        (x) => x.code === "@azure-tools/typespec-azure-core/no-operation-at-original-uri",
      ),
    ).toHaveLength(1);
  });

  it("carries status metadata through LRO and paging composition", async () => {
    const { program } = await Tester.compile(
      operation
        .replace(
          '@route("/jobs")',
          `model StartResponse {
  @statusCode statusCode: 202;
  @pollingLocation
  @header("Operation-Location")
  operationLocation: ResourceLocation<JobState>;
  @pageItems items: string[];
}

@route("/jobs")`,
        )
        .replace(
          `op start is Azure.Core.Foundations.LongRunningOperation<
  {},
  AcceptedResponse,
  {},
  {}
>;`,
          `@list
op start(): StartResponse;`,
        ),
    );
    const context = await createSdkContextForTester(program);
    const method = context.sdkPackage.clients[0].methods.find((x) => x.name === "start");
    ok(method);
    strictEqual(method.kind, "lropaging");
    expect(method.lroMetadata.statusMetadata?.map((x) => x.property.name)).toEqual([
      "percentComplete",
      "details",
      "requestToken",
    ]);
  });
});
