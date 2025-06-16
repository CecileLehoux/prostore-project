"use client";

import { Cart, CartItem } from "@/types";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { Minus, Plus, Loader } from "lucide-react";
import { toast, Toaster } from "sonner";
import { addItemToCart, removeItemFromCart } from "@/lib/actions/cart.actions";
import { useTransition } from "react";
const AddToCart = ({ item, cart }: { item: CartItem; cart?: Cart }) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handelAddToCart = async () => {
    startTransition(async () => {
      const response = await addItemToCart(item);

      if (!response.success) {
        toast.error(response.message, {
          className: "bg-red-500 text-white hover:bg-red-600",
        });
        return;
      }

      toast.success(response.message, {
        action: {
          label: "Go To Cart",
          onClick: () => router.push("/cart"),
        },
        className: "bg-primary text-white hover:bg-gray-800",
      });
    });
  };

  const existItem =
    cart &&
    cart.items.find((cartItem) => cartItem.productId === item.productId);

  const handleRemoveFromCart = async () => {
    startTransition(async () => {
      const response = await removeItemFromCart(item.productId);
      console.log("response", response);
      if (!response.success) {
        toast.error(response.message, {
          className: "bg-red-500 text-white hover:bg-red-600",
        });
      } else {
        toast.success(response.message, {
          action: {
            label: "Go To Cart",
            onClick: () => router.push("/cart"),
          },
          className: "bg-primary text-white hover:bg-gray-800",
        });
      }
    });
  };

  return (
    <div>
      <Toaster richColors />
      {existItem ? (
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={handleRemoveFromCart}
          >
            {isPending ? (
              <Loader className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Minus className="mr-2 h-4 w-4" />
            )}
          </Button>
          <span className="px-2">{existItem.qty}</span>
          <Button variant={"outline"} type="button" onClick={handelAddToCart}>
            {isPending ? (
              <Loader className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
          </Button>
        </div>
      ) : (
        <Button className="w-full" type="button" onClick={handelAddToCart}>
          {isPending ? (
            <Loader className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Plus className="mr-2 h-4 w-4" />
          )}
          Add to cart
        </Button>
      )}
    </div>
  );
};

export default AddToCart;
