function getAbsPath() {
  var routedataPath = cordova.file.applicationDirectory;
  return routedataPath;
}

function getServerPath() {
  localStorage.setItem("desarrollo", 2)
  //var url = 'http://10.104.2.4/pepeneo/';

  if (localStorage.getItem("desarrollo") == 1) {
    var url = 'http://' + localStorage.getItem('ip') + ':3000/api/v1/';
  } else {
    var url = 'http://' + localStorage.getItem('ip') + ':8080/listenGET/?module=httpFunctions';
  }
  //var url= 'http://'+localStorage.getItem('ip')+':3000/api/v1'
  return url;
}

function ValidateIPaddress(ipaddress) {
  if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
    return (true)
  }
  alert("You have entered an invalid IP address!")
  return (false)
} 