
function saveData() {
    let name = document.getElementById("name").value;
    let dob = document.getElementById("dob").value;
    let subject = document.getElementById("subject").value;
    document.getElementById("result").innerHTML= "Name: "+ name + "<br>" +
    "Date of Birth: " + dob + "<br>" + 
    "Subject: " + subject;
}
