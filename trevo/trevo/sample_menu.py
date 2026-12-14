"""A starter menu for a Nepali restaurant. PRICES ARE PLACEHOLDERS (not checked against a real menu):
the owner is told to edit them. Quantities are in grams, millilitres or pieces."""

# course -> [(dish, price in Rs)]
DISHES = {
	"Momo": [
		("Veg Momo", 150), ("Buff Steam Momo", 180), ("Chicken Steam Momo", 200), ("Chicken Fry Momo", 230),
		("Jhol Momo", 220), ("C Momo", 250), ("Kothey Momo", 240),
	],
	"Meals": [
		("Dal Bhat Veg Set", 350), ("Dal Bhat Chicken Set", 480), ("Dal Bhat Mutton Set", 650), ("Thakali Set", 600),
		("Newari Khaja Set", 550), ("Chicken Sekuwa", 420), ("Buff Choila", 350), ("Bara", 180), ("Chatamari", 200),
	],
	"Noodles & Rice": [
		("Veg Chowmein", 160), ("Chicken Chowmein", 200), ("Buff Chowmein", 180), ("Thukpa", 220),
		("Veg Fried Rice", 180), ("Chicken Fried Rice", 230), ("Chilli Chicken", 350),
	],
	"Snacks": [
		("Samosa", 60), ("Pakoda", 120), ("French Fries", 180), ("Aloo Sandeko", 150), ("Bhatmas Sandeko", 140), ("Chatpate", 120),
	],
	"Drinks": [
		("Masala Tea", 60), ("Milk Tea", 50), ("Black Tea", 40), ("Coffee", 120), ("Lassi", 140), ("Mango Lassi", 180),
		("Fresh Lime Soda", 120), ("Soft Drink", 80), ("Water 1L", 40),
	],
	"Desserts": [("Sel Roti", 80), ("Kheer", 120), ("Juju Dhau", 150), ("Gulab Jamun", 100)],
}

# ingredient -> unit ("kg" counts in grams, "litre" in ml, "piece" in pieces)
INGREDIENTS = {
	"Flour": "kg", "Cabbage": "kg", "Onion": "kg", "Buff meat": "kg", "Chicken meat": "kg", "Rice": "kg", "Lentils": "kg",
	"Noodles": "kg", "Milk": "litre", "Tea leaf": "kg", "Sugar": "kg", "Curd": "litre", "Cooking oil": "litre",
	"Mixed vegetables": "kg", "Masala": "kg", "Eggs": "piece",
}

# dish -> (portions made, [(ingredient, qty in g / ml / pieces)])
RECIPES = {
	"Veg Momo": (1, [("Flour", 80), ("Cabbage", 60), ("Onion", 20), ("Masala", 5)]),
	"Buff Steam Momo": (1, [("Flour", 80), ("Buff meat", 70), ("Onion", 20), ("Masala", 5)]),
	"Chicken Steam Momo": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 20), ("Masala", 5)]),
	"Masala Tea": (1, [("Milk", 120), ("Tea leaf", 3), ("Sugar", 10), ("Masala", 1)]),
	"Milk Tea": (1, [("Milk", 150), ("Tea leaf", 3), ("Sugar", 10)]),
	"Lassi": (1, [("Curd", 200), ("Sugar", 20)]),
	"Veg Chowmein": (1, [("Noodles", 150), ("Mixed vegetables", 80), ("Cooking oil", 15)]),
	"Chicken Chowmein": (1, [("Noodles", 150), ("Chicken meat", 70), ("Mixed vegetables", 50), ("Cooking oil", 15)]),
	"Buff Chowmein": (1, [("Noodles", 150), ("Buff meat", 70), ("Mixed vegetables", 50), ("Cooking oil", 15)]),
	"Veg Fried Rice": (1, [("Rice", 200), ("Mixed vegetables", 80), ("Cooking oil", 15), ("Eggs", 1)]),
	"Chicken Fried Rice": (1, [("Rice", 200), ("Chicken meat", 70), ("Cooking oil", 15), ("Eggs", 1)]),
	"Dal Bhat Veg Set": (1, [("Rice", 250), ("Lentils", 80), ("Mixed vegetables", 120), ("Cooking oil", 15)]),
}

TABLES = ["T1", "T2", "T3", "T4", "T5", "T6"]
