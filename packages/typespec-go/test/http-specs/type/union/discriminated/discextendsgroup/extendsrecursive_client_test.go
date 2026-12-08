// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package discextendsgroup_test

import (
	"context"
	"discextendsgroup"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func recursivePet() *discextendsgroup.RecursiveCat {
	return &discextendsgroup.RecursiveCat{
		Kind: to.Ptr("cat"),
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
		Friend: &discextendsgroup.RecursiveDog{
			Kind: to.Ptr("dog"),
			Name: to.Ptr("Rex"),
			Bark: to.Ptr(false),
		},
		Friends: []discextendsgroup.RecursivePetBaseClassification{
			&discextendsgroup.RecursiveCat{
				Kind: to.Ptr("cat"),
				Name: to.Ptr("Kitten"),
				Meow: to.Ptr(false),
			},
		},
		Lookup: map[string]discextendsgroup.RecursivePetBaseClassification{
			"best": &discextendsgroup.RecursiveDog{
				Kind: to.Ptr("dog"),
				Name: to.Ptr("Rex"),
				Bark: to.Ptr(false),
			},
		},
	}
}

func TestExtendsRecursiveClientGet(t *testing.T) {
	client := newClient(t).NewExtendsRecursiveClient()
	resp, err := client.Get(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, recursivePet(), resp.RecursivePetBaseClassification)
}

func TestExtendsRecursiveClientPut(t *testing.T) {
	client := newClient(t).NewExtendsRecursiveClient()
	resp, err := client.Put(context.Background(), recursivePet(), nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
