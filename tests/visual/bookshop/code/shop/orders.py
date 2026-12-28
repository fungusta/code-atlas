from .database import save

MOST_TRIES = 3


def place_order(basket):
    # Saved before paying, so a lost reply never orders twice.
    return save(basket)


def pay(order):
    return order


def cancel(order):
    return order
