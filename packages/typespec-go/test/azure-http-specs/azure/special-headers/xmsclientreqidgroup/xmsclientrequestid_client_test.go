// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package xmsclientreqidgroup_test

import (
	"context"
	"net/http"
	"testing"
	"xmsclientreqidgroup"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/policy"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func TestXMSClientRequestIDClient_Get(t *testing.T) {
	client, err := xmsclientreqidgroup.NewXMSClientRequestIDClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	const requestID = "123e4567-e89b-12d3-a456-426614174000"
	var httpResp *http.Response
	resp, err := client.Get(policy.WithCaptureResponse(context.Background(), &httpResp), &xmsclientreqidgroup.XMSClientRequestIDClientGetOptions{
		ClientRequestID: to.Ptr(requestID),
	})
	require.NoError(t, err)
	require.Zero(t, resp)
	require.EqualValues(t, requestID, httpResp.Header.Get("x-ms-client-request-id"))
}
