// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

import { describe, expect, it } from "vitest";

import * as go from "../../src/codemodel/index.js";
import { emitGoFor, gofmt } from "./scenario-runner.js";

describe("Runtime values", () => {
  // the adapter doesn't (yet) produce client-side defaults with runtime values,
  // so the optional headers are converted after adaptation.
  it("computes client-side default header values only when the option isn't specified", async () => {
    const files = await emitGoFor(
      `
      @service
      namespace Widgets;

      @get op read(
        @header("x-ms-client-request-id") clientRequestId?: string,
        @header("x-ms-sent") sent?: utcDateTime,
      ): void;
    `,
      { "generate-fakes": true },
      {},
      (codeModel) => {
        for (const client of codeModel.root.clients) {
          for (const method of client.methods) {
            for (const param of method.parameters) {
              if (param.kind !== "headerScalarParam") {
                continue;
              }
              const value = param.headerName === "x-ms-sent" ? "now" : "uuid";
              param.style = new go.ClientSideDefault(new go.RuntimeValue(value));
            }
          }
        }
      },
    );

    // gofmt fails on syntax errors
    const client = gofmt(files.get("zz_widgets_client.go")!);
    expect(client).toContain(
      `	if options != nil && options.ClientRequestID != nil {
		req.Raw().Header["X-Ms-Client-Request-Id"] = []string{*options.ClientRequestID}
	} else {
		if uuidV, uuidErr := runtime.NewUUID(); uuidErr != nil {
			return nil, uuidErr
		} else {
			req.Raw().Header["X-Ms-Client-Request-Id"] = []string{uuidV}
		}
	}
	if options != nil && options.Sent != nil {
		req.Raw().Header["x-ms-sent"] = []string{datetime.RFC7231(*options.Sent).String()}
	} else {
		req.Raw().Header["x-ms-sent"] = []string{datetime.RFC7231(time.Now()).String()}
	}
`,
    );
    expect(files.get("zz_options.go")).toContain("ClientRequestID *string");
    gofmt(files.get("fake/zz_widgets_server.go")!);
  });

  it("scopes its locals so they can't collide with params, keywords, or other locals", async () => {
    const files = await emitGoFor(`
      @service
      namespace Widgets;

      @post op action(
        @header("Repeatability-Request-ID") map?: string,
        @header("Repeatability-First-Sent") runtime?: utcDateTime,
        @body aux: utcDateTime[],
      ): void;
    `);

    // gofmt fails on syntax errors (e.g. a local named map)
    const client = gofmt(files.get("zz_widgets_client.go")!);
    expect(client).toContain(
      `	if uuidV, uuidErr := runtime.NewUUID(); uuidErr != nil {
		return nil, uuidErr
	} else {
		req.Raw().Header["Repeatability-Request-ID"] = []string{uuidV}
	}
`,
    );
  });

  it("removes a parameter group that only contains runtime values", async () => {
    const files = await emitGoFor(
      `
      @service
      namespace Widgets;

      model RepeatHeaders {
        @header("Repeatability-Request-ID") repeatabilityRequestId?: string;
        @header("Repeatability-First-Sent") repeatabilityFirstSent?: utcDateTime;
      }

      @post op action(headers: RepeatHeaders): void;
    `,
      { "generate-fakes": true },
    );

    expect(files.get("zz_widgets_client.go")).toContain(
      "func (client *WidgetsClient) Action(ctx context.Context, options *WidgetsClientActionOptions)",
    );
    expect(files.get("zz_options.go")).not.toContain("RepeatHeaders");
    expect(files.get("fake/zz_widgets_server.go")).toContain("w.srv.Action(req.Context(), nil)");
  });
});
