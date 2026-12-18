// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package versionedgroup_test

import (
	"context"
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
