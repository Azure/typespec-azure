// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package coretraitsgroup_test

import (
	"context"
	"coretraitsgroup"
	"testing"
	"time"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

// the mock API validates the Repeatability-Request-ID and Repeatability-First-Sent headers set by the generated code
func TestTraitsClientRepeatableAction(t *testing.T) {
	client, err := coretraitsgroup.NewTraitsClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	resp, err := client.RepeatableAction(context.Background(), 1, coretraitsgroup.UserActionParam{
		UserActionValue: to.Ptr("test"),
	}, nil)
	require.NoError(t, err)
	require.EqualValues(t, coretraitsgroup.UserActionResponse{
		UserActionResult: to.Ptr("test"),
	}, resp.UserActionResponse)
	require.NotNil(t, resp.RepeatabilityResult)
	require.EqualValues(t, coretraitsgroup.RepeatabilityResultAccepted, *resp.RepeatabilityResult)
}

func TestTraitsClientSmokeTest(t *testing.T) {
	client, err := coretraitsgroup.NewTraitsClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	const clientRequestID = "86aede1f-96fa-4e7f-b1e1-bf8a947cb804"
	resp, err := client.SmokeTest(context.Background(), 1, "123", &coretraitsgroup.TraitsClientSmokeTestOptions{
		ClientRequestID:   to.Ptr(clientRequestID),
		IfMatch:           to.Ptr(`"valid"`),
		IfModifiedSince:   to.Ptr(time.Date(2021, time.August, 26, 14, 38, 0, 0, time.UTC)),
		IfNoneMatch:       to.Ptr(`"invalid"`),
		IfUnmodifiedSince: to.Ptr(time.Date(2022, time.August, 26, 14, 38, 0, 0, time.UTC)),
	})
	require.NoError(t, err)
	require.EqualValues(t, coretraitsgroup.User{
		ID:   to.Ptr[int32](1),
		Name: to.Ptr("Madge"),
	}, resp.User)
	require.EqualValues(t, to.Ptr("456"), resp.Bar)
	require.EqualValues(t, to.Ptr(clientRequestID), resp.ClientRequestID)
	require.EqualValues(t, to.Ptr("11bdc430-65e8-45ad-81d9-8ffa60d55b59"), resp.EtagHeader)
}
