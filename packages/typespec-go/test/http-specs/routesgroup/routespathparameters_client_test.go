// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package routesgroup_test

import (
	"context"
	"net/http"
	"routesgroup"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/stretchr/testify/require"
)

func TestRoutesPathParameters(t *testing.T) {
	client := newRoutesClient(t).NewRoutesPathParametersClient()
	template, err := client.TemplateOnly(context.Background(), "a", nil)
	require.NoError(t, err)
	require.Zero(t, template)
	explicit, err := client.Explicit(context.Background(), "a", nil)
	require.NoError(t, err)
	require.Zero(t, explicit)
	annotation, err := client.AnnotationOnly(context.Background(), "a", nil)
	require.NoError(t, err)
	require.Zero(t, annotation)
}

// recordingTransport answers every request with 204 and records the path of each one.
type recordingTransport struct {
	paths []string
}

func (r *recordingTransport) Do(req *http.Request) (*http.Response, error) {
	r.paths = append(r.paths, req.URL.EscapedPath())
	return &http.Response{Request: req, StatusCode: http.StatusNoContent, Header: http.Header{}, Body: http.NoBody}, nil
}

func TestRoutesPathParametersDotSegments(t *testing.T) {
	transport := &recordingTransport{}
	client, err := routesgroup.NewRoutesClientWithNoCredential("http://localhost:3000", &routesgroup.RoutesClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: transport},
	})
	require.NoError(t, err)
	pathParameters := client.NewRoutesPathParametersClient()
	for _, value := range []string{".", ".."} {
		_, err = pathParameters.TemplateOnly(context.Background(), value, nil)
		require.EqualError(t, err, "parameter param cannot be '.' or '..'")
	}
	require.Empty(t, transport.paths)
	for _, value := range []string{"...", "a..b"} {
		_, err = pathParameters.TemplateOnly(context.Background(), value, nil)
		require.NoError(t, err)
	}
	require.Equal(t, []string{"/routes/path/template-only/...", "/routes/path/template-only/a..b"}, transport.paths)
}
