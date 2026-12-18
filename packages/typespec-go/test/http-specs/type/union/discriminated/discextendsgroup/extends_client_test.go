// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package discextendsgroup_test

import (
	"discextendsgroup"
	"testing"

	"github.com/stretchr/testify/require"
)

func newClient(t *testing.T) *discextendsgroup.ExtendsClient {
	t.Helper()
	client, err := discextendsgroup.NewExtendsClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	return client
}
