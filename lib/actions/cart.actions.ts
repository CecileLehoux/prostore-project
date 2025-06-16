"use server";
import { cookies } from "next/headers";
import { CartItem } from "@/types";
import { convertToPlainObject, formatError, round2 } from "../utils";
import { auth } from "@/auth";
import { prisma } from "@/db/prisma";
import { cartItemSchema, insertCartSchema } from "../validations";
import { revalidatePath } from "next/cache";
import { Prisma } from "../generated/prisma";

//Calculate cart total price
const calcPrice = (items: CartItem[]) => {
  const itemsPrice = round2(
    items.reduce((acc, item) => acc + Number(item.price) * item.qty, 0)
  );
  const shippingPrice = round2(itemsPrice > 100 ? 0 : 10); // Free shipping for orders over $100
  const taxPrice = round2(itemsPrice * 0.15); // 15% tax
  const totalPrice = round2(itemsPrice + shippingPrice + taxPrice);

  return {
    itemsPrice: itemsPrice.toFixed(2),
    shippingPrice: shippingPrice.toFixed(2),
    taxPrice: taxPrice.toFixed(2),
    totalPrice: totalPrice.toFixed(2),
  };
};

export async function addItemToCart(data: CartItem) {
  try {
    //check for cart cookie
    const sessionCartId = (await cookies()).get("sessionCartId")?.value;

    if (!sessionCartId) {
      throw new Error("Session cart ID not found. Please try again.");
    }

    // get session and user id

    const session = await auth();
    const userId = session?.user?.id ? (session.user.id as string) : undefined;

    //getCart
    const cart = await getMyCart();

    //Parse and validate item
    const item = cartItemSchema.parse(data);

    const product = await prisma.product.findUnique({
      where: { id: item.productId },
    });

    if (!product) {
      throw new Error("Product not found. Please try again.");
    }

    console.log("cart", cart);

    if (cart === undefined) {
      // Create a new cart if it doesn't exist
      const newCart = insertCartSchema.parse({
        userId: userId,
        items: [item],
        sessionCartId: sessionCartId,
        ...calcPrice([item]),
      });
      await prisma.cart.create({ data: newCart });
      revalidatePath(`/product/${product.slug}`);
      return {
        success: true,
        message: `${product.name} added to cart successfully`,
      };
    } else {
      // check if item already exists in cart
      const existItem = (cart.items as CartItem[]).find(
        (cartItem) => cartItem.productId === item.productId
      );
      if (existItem) {
        // check the stock
        if (product.stock < existItem.qty + 1) {
          throw new Error("Not enough stock available for this product.");
        }

        // increase the quantity if it exists
        (cart.items as CartItem[]).find(
          (cartItem) => cartItem.productId === item.productId
        )!.qty = existItem.qty + 1;
      } else {
        // if item does not exist, add it to the cart
        // check the stock
        if (product.stock < 1) {
          throw new Error("Not enough stock available for this product.");
        }

        // add item to cart
        (cart.items as CartItem[]).push(item);
      }

      // save to the database
      await prisma.cart.update({
        where: { id: cart.id },
        data: {
          items: cart.items as Prisma.CartUpdateitemsInput[],
          ...calcPrice(cart.items as CartItem[]),
        },
      });
      revalidatePath(`/product/${product.slug}`);
      return {
        success: true,
        message: `${product.name} ${
          existItem ? "updated in" : "added to"
        }  cart successfully`,
      };
    }
  } catch (error) {
    console.error("Error adding item to cart:", error);
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getMyCart() {
  const sessionCartId = (await cookies()).get("sessionCartId")?.value;

  if (!sessionCartId) {
    throw new Error("Session cart ID not found. Please try again.");
  }

  // get session and user id

  const session = await auth();
  const userId = session?.user?.id ? (session.user.id as string) : undefined;

  // get user cart from database
  const cart = await prisma.cart.findFirst({
    where: userId ? { userId: userId } : { sessionCartId: sessionCartId },
  });

  // add to database

  if (!cart) return undefined;

  return convertToPlainObject({
    ...cart,
    items: cart.items as CartItem[],
    itemsPrice: cart.itemsPrice.toString(),
    totalPrice: cart.totalPrice.toString(),
    shippingPrice: cart.shippingPrice.toString(),
    taxPrice: cart.taxPrice.toString(),
  }); // Convert Prisma object to plain object
}

export async function removeItemFromCart(productId: string) {
  try {
    const sessionCartId = (await cookies()).get("sessionCartId")?.value;

    if (!sessionCartId) {
      throw new Error("Session cart ID not found. Please try again.");
    }
    const product = await prisma.product.findFirst({
      where: { id: productId },
    });
    if (!product) {
      throw new Error("Product not found. Please try again.");
    }
    // get user cart
    const cart = await getMyCart();
    if (!cart) {
      throw new Error("Cart not found. Please try again.");
    }

    // check if cart has items
    const exist = (cart.items as CartItem[]).find(
      (item) => item.productId === productId
    );
    if (!exist) {
      throw new Error("Item not found in cart. Please try again.");
    }

    //// check if item is the only item in the cart

    if (exist.qty === 1) {
      cart.items = (cart.items as CartItem[]).filter(
        (item) => item.productId !== productId
      );
    } else {
      // decrease the quantity if it exists
      (cart.items as CartItem[]).find(
        (item) => item.productId === productId
      )!.qty = exist.qty - 1;
    }
    // update the cart in the database
    await prisma.cart.update({
      where: { id: cart.id },
      data: {
        items: cart.items as Prisma.CartUpdateitemsInput[],
        ...calcPrice(cart.items as CartItem[]),
      },
    });
    revalidatePath(`/product/${product.slug}`);
    return {
      success: true,
      message: `${product.name} was removed from cart successfully`,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}
