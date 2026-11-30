// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package bodyornocontentgroup_test

import (
	"bodyornocontentgroup"
	"context"
	"net/http"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func TestBodyOrNoContentClientGetBody(t *testing.T) {
	client, err := bodyornocontentgroup.NewBodyOrNoContentClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	var rawResp *http.Response
	resp, err := client.GetBody(runtime.WithCaptureResponse(context.Background(), &rawResp), nil)
	require.NoError(t, err)
	require.Equal(t, http.StatusOK, rawResp.StatusCode)
	require.EqualValues(t, &bodyornocontentgroup.BlobLayout{Content: to.Ptr("hello")}, resp.BlobLayout)
	require.EqualValues(t, to.Ptr("body-request"), resp.RequestID)
}

func TestBodyOrNoContentClientGetNoContent(t *testing.T) {
	client, err := bodyornocontentgroup.NewBodyOrNoContentClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	var rawResp *http.Response
	resp, err := client.GetNoContent(runtime.WithCaptureResponse(context.Background(), &rawResp), nil)
	require.NoError(t, err)
	require.Equal(t, http.StatusNoContent, rawResp.StatusCode)
	require.Nil(t, resp.BlobLayout)
	require.EqualValues(t, to.Ptr("no-content-request"), resp.RequestID)
}
