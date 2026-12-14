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

func TestExtendsEnumDiscriminatorOperationsClientGetCat(t *testing.T) {
	client := newClient(t).NewExtendsEnumDiscriminatorClient().NewExtendsEnumDiscriminatorOperationsClient()
	resp, err := client.GetCat(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.EnumCat{
		Kind: to.Ptr(discextendsgroup.PetKindCat),
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, resp.EnumPetBaseClassification)
}

func TestExtendsEnumDiscriminatorOperationsClientPutCat(t *testing.T) {
	client := newClient(t).NewExtendsEnumDiscriminatorClient().NewExtendsEnumDiscriminatorOperationsClient()
	resp, err := client.PutCat(context.Background(), &discextendsgroup.EnumCat{
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}

func TestExtendsEnumDiscriminatorOperationsClientGetDog(t *testing.T) {
	client := newClient(t).NewExtendsEnumDiscriminatorClient().NewExtendsEnumDiscriminatorOperationsClient()
	resp, err := client.GetDog(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.EnumDog{
		Kind: to.Ptr(discextendsgroup.PetKindDog),
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, resp.EnumPetBaseClassification)
}

func TestExtendsEnumDiscriminatorOperationsClientPutDog(t *testing.T) {
	client := newClient(t).NewExtendsEnumDiscriminatorClient().NewExtendsEnumDiscriminatorOperationsClient()
	resp, err := client.PutDog(context.Background(), &discextendsgroup.EnumDog{
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
