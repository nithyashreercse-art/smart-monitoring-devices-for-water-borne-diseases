from flask import Flask, render_template

app = Flask(__name__)

@app.route("/")
def dashboard():
    return render_template("index.html")

if __name__ == "__main__":
    # Backend API runs on port 5000; keep the frontend on port 5001.
    app.run(host="127.0.0.1", port=5001, debug=True)
