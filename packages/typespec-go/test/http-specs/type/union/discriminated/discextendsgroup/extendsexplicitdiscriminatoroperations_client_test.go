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

func TestExtendsExplicitDiscriminatorOperationsClientGetCat(t *testing.T) {
	client := newClient(t).NewExtendsExplicitDiscriminatorClient().NewExtendsExplicitDiscriminatorOperationsClient()
	resp, err := client.GetCat(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.ExplicitCat{
		Kind: to.Ptr("cat"),
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, resp.ExplicitPetBaseClassification)
}

func TestExtendsExplicitDiscriminatorOperationsClientPutCat(t *testing.T) {
	client := newClient(t).NewExtendsExplicitDiscriminatorClient().NewExtendsExplicitDiscriminatorOperationsClient()
	resp, err := client.PutCat(context.Background(), &discextendsgroup.ExplicitCat{
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}

func TestExtendsExplicitDiscriminatorOperationsClientGetDog(t *testing.T) {
	client := newClient(t).NewExtendsExplicitDiscriminatorClient().NewExtendsExplicitDiscriminatorOperationsClient()
	resp, err := client.GetDog(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.ExplicitDog{
		Kind: to.Ptr("dog"),
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, resp.ExplicitPetBaseClassification)
}

func TestExtendsExplicitDiscriminatorOperationsClientPutDog(t *testing.T) {
	client := newClient(t).NewExtendsExplicitDiscriminatorClient().NewExtendsExplicitDiscriminatorOperationsClient()
	resp, err := client.PutDog(context.Background(), &discextendsgroup.ExplicitDog{
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
