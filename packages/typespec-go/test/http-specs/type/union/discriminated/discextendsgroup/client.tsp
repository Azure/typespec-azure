// Go emits all types into a single package, so rename the same-named
// types declared in each namespace of the spec to avoid collisions.
import "@azure-tools/typespec-client-generator-core";

using Azure.ClientGenerator.Core;
using Type.Union.Discriminated.Extends;

@@clientName(ExplicitDiscriminator.PetBase, "ExplicitPetBase", "go");
@@clientName(ExplicitDiscriminator.Cat, "ExplicitCat", "go");
@@clientName(ExplicitDiscriminator.Dog, "ExplicitDog", "go");

@@clientName(InjectedDiscriminator.PetBase, "InjectedPetBase", "go");
@@clientName(InjectedDiscriminator.Cat, "InjectedCat", "go");
@@clientName(InjectedDiscriminator.Dog, "InjectedDog", "go");

@@clientName(CustomDiscriminator.PetBase, "CustomPetBase", "go");
@@clientName(CustomDiscriminator.Cat, "CustomCat", "go");
@@clientName(CustomDiscriminator.Dog, "CustomDog", "go");

@@clientName(EnumDiscriminator.PetBase, "EnumPetBase", "go");
@@clientName(EnumDiscriminator.Cat, "EnumCat", "go");
@@clientName(EnumDiscriminator.Dog, "EnumDog", "go");

@@clientName(Recursive.PetBase, "RecursivePetBase", "go");
@@clientName(Recursive.Cat, "RecursiveCat", "go");
@@clientName(Recursive.Dog, "RecursiveDog", "go");
