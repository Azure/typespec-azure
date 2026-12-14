// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package repeatabilitygroup_test

import (
	"context"
	"repeatabilitygroup"
	"testing"

	"github.com/stretchr/testify/require"
)

// the mock API validates the Repeatability-Request-ID and Repeatability-First-Sent headers set by the generated code
func TestRepeatabilityClientImmediateSuccess(t *testing.T) {
	client, err := repeatabilitygroup.NewRepeatabilityClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	resp, err := client.ImmediateSuccess(context.Background(), nil)
	require.NoError(t, err)
	require.NotNil(t, resp.RepeatabilityResult)
	require.EqualValues(t, repeatabilitygroup.ImmediateSuccessResponseRepeatabilityResultAccepted, *resp.RepeatabilityResult)
}
