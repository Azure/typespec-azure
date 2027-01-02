// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package versionedgroup_test

import (
	"context"
	"net/http"
	"testing"
	"versionedgroup"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/stretchr/testify/require"
)

func newVersionedClient(t *testing.T, apiVersion string) *versionedgroup.VersionedClient {
	client, err := versionedgroup.NewVersionedClientWithNoCredential("http://localhost:3000", &versionedgroup.VersionedClientOptions{
		ClientOptions: azcore.ClientOptions{
			APIVersion: apiVersion,
		},
	})
	require.NoError(t, err)
	return client
}

func TestVersionedClientWithoutAPIVersion(t *testing.T) {
	resp, err := newVersionedClient(t, "").WithoutAPIVersion(context.Background(), nil)
	require.NoError(t, err)
	require.True(t, resp.Success)
}

func TestVersionedClientWithoutAPIVersionWithAPIVersionOverride(t *testing.T) {
	// overriding the client's API version must not add it to operations without one
	resp, err := newVersionedClient(t, "2021-01-01-preview").WithoutAPIVersion(context.Background(), nil)
	require.NoError(t, err)
	require.True(t, resp.Success)
}

func TestVersionedClientWithPathAPIVersion(t *testing.T) {
	resp, err := newVersionedClient(t, "").WithPathAPIVersion(context.Background(), nil)
	require.NoError(t, err)
	require.True(t, resp.Success)
}

func TestVersionedClientWithQueryAPIVersion(t *testing.T) {
	resp, err := newVersionedClient(t, "").WithQueryAPIVersion(context.Background(), nil)
	require.NoError(t, err)
	require.True(t, resp.Success)
}

func TestVersionedClientWithQueryOldAPIVersion(t *testing.T) {
	resp, err := newVersionedClient(t, "2021-01-01-preview").WithQueryOldAPIVersion(context.Background(), nil)
	require.NoError(t, err)
	require.True(t, resp.Success)
}

// recordingTransport answers every request with 200 and records the path of each one.
type recordingTransport struct {
	paths []string
}

func (r *recordingTransport) Do(req *http.Request) (*http.Response, error) {
	r.paths = append(r.paths, req.URL.EscapedPath())
	return &http.Response{Request: req, StatusCode: http.StatusOK, Header: http.Header{}, Body: http.NoBody}, nil
}

func TestVersionedClientWithPathAPIVersionDotSegments(t *testing.T) {
	transport := &recordingTransport{}
	call := func(apiVersion string) error {
		client, err := versionedgroup.NewVersionedClientWithNoCredential("http://localhost:3000", &versionedgroup.VersionedClientOptions{
			ClientOptions: azcore.ClientOptions{APIVersion: apiVersion, Transport: transport},
		})
		require.NoError(t, err)
		_, err = client.WithPathAPIVersion(context.Background(), nil)
		return err
	}
	for _, apiVersion := range []string{".", ".."} {
		require.EqualError(t, call(apiVersion), "parameter apiVersion cannot be '.' or '..'")
	}
	require.Empty(t, transport.paths)
	for _, apiVersion := range []string{"...", "a..b"} {
		require.NoError(t, call(apiVersion))
	}
	require.Equal(t, []string{
		"/server/versions/versioned/with-path-api-version/...",
		"/server/versions/versioned/with-path-api-version/a..b",
	}, transport.paths)
}
