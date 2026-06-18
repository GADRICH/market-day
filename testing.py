class BankAccount:
    def __init__(self,name,balance=""):
        self.name = name
        self.balance = 3000
        print(f"{self.name} Your balance is {self.balance}")

    def deposit(self):
        while True:
            amount = int(input("How much do you want to deposit?"))
            if amount > 10000:
                print("Amount too much. Please enter any amount between 1000 to 5000")
                continue
            else:
                self.balance += amount
                print(f"You added the sum of {amount} to your balance \n Your new balance is {self.balance}")
                break
    
    def withdraw(self):
        while True:
            amount = int(input("How much do you want to withdraw?"))
            if amount < 0 or amount > self.balance:
                print("Invalid please try again")
                continue
            else:
                self.balance -= amount
                print(f"You witdrew the sum of {amount} form your balance \n Your new balance is {self.balance}")
                break

acct1 = BankAccount("Amaka")
acct1.withdraw()

