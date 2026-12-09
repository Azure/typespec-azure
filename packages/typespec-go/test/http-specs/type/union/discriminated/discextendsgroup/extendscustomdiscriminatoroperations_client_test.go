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

func TestExtendsCustomDiscriminatorOperationsClientGetCat(t *testing.T) {
	client := newClient(t).NewExtendsCustomDiscriminatorClient().NewExtendsCustomDiscriminatorOperationsClient()
	resp, err := client.GetCat(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.CustomCat{
		PetType: to.Ptr("feline"),
		Name:    to.Ptr("Whiskers"),
		Meow:    to.Ptr(true),
	}, resp.CustomPetBaseClassification)
}

func TestExtendsCustomDiscriminatorOperationsClientPutCat(t *testing.T) {
	client := newClient(t).NewExtendsCustomDiscriminatorClient().NewExtendsCustomDiscriminatorOperationsClient()
	resp, err := client.PutCat(context.Background(), &discextendsgroup.CustomCat{
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}

func TestExtendsCustomDiscriminatorOperationsClientGetDog(t *testing.T) {
	client := newClient(t).NewExtendsCustomDiscriminatorClient().NewExtendsCustomDiscriminatorOperationsClient()
	resp, err := client.GetDog(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.CustomDog{
		PetType: to.Ptr("canine"),
		Name:    to.Ptr("Rex"),
		Bark:    to.Ptr(false),
	}, resp.CustomPetBaseClassification)
}

func TestExtendsCustomDiscriminatorOperationsClientPutDog(t *testing.T) {
	client := newClient(t).NewExtendsCustomDiscriminatorClient().NewExtendsCustomDiscriminatorOperationsClient()
	resp, err := client.PutDog(context.Background(), &discextendsgroup.CustomDog{
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
